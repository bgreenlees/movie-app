import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: {
    tVShow: { findUnique: vi.fn(), create: vi.fn() },
    tVWatchlistEntry: { create: vi.fn(), update: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), deleteMany: vi.fn() },
  },
}));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/db", () => ({ prisma: m.prisma }));
vi.mock("@/lib/tmdb", () => ({ tmdb: { getTVShowDetails: vi.fn() } }));
vi.mock("@/lib/validation", () => import("../../../../lib/validation"));
vi.mock("@/lib/entryState", () => import("../../../../lib/entryState"));
vi.mock("@/lib/listRequest", () => import("../../../../lib/listRequest"));

import { NextRequest } from "next/server";
import { GET, POST } from "./route";

const post = (body: unknown) =>
  POST(new Request("http://localhost/api/tv/watchlist", { method: "POST", body: JSON.stringify(body) }) as never);

// Prisma's error for "record to update not found" (the row changed since it was read).
const staleWrite = () => Object.assign(new Error("No record found"), { code: "P2025" });
// Prisma's error for a unique-constraint violation (another request inserted the row first).
const uniqueViolation = () => Object.assign(new Error("Unique constraint failed"), { code: "P2002" });

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "u1" } });
  m.prisma.tVShow.findUnique.mockResolvedValue({ id: 1399 });
  // mockReset (not clear) so a one-off or rejected implementation from one test can't leak into the next.
  for (const fn of [m.prisma.tVWatchlistEntry.create, m.prisma.tVWatchlistEntry.update, m.prisma.tVWatchlistEntry.findUnique]) {
    fn.mockReset();
  }
  m.prisma.tVWatchlistEntry.create.mockResolvedValue({ id: "t1" });
  m.prisma.tVWatchlistEntry.update.mockResolvedValue({ id: "t1" });
  m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(null);
});

describe("POST /api/tv/watchlist validation", () => {
  it.each([
    ["tvShowId abc", { tvShowId: "abc" }, "tvShowId"],
    ["rating 999", { tvShowId: 1399, rating: 999 }, "rating"],
    ["1 MB review", { tvShowId: 1399, review: "a".repeat(1_000_000) }, "review"],
    ["unknown status", { tvShowId: 1399, status: "BOGUS" }, "status"],
    ["season 501", { tvShowId: 1399, currentSeason: 501 }, "currentSeason"],
    ["episode -1", { tvShowId: 1399, currentEpisode: -1 }, "currentEpisode"],
  ])("returns 400 for %s", async (_n, body, field) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain(field);
    expect(m.prisma.tVWatchlistEntry.create).not.toHaveBeenCalled();
    expect(m.prisma.tVWatchlistEntry.update).not.toHaveBeenCalled();
  });

  it("saves normal progress, and WATCHING is accepted", async () => {
    const res = await post({ tvShowId: 1399, status: "WATCHING", rating: null, currentSeason: 2, currentEpisode: 5, platform: null, review: null });
    expect(res.status).toBe(201);
    expect(m.prisma.tVWatchlistEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "WATCHING", currentSeason: 2, currentEpisode: 5, rating: null }) })
    );
  });

  it("writes flags that match the status on create", async () => {
    await post({ tvShowId: 1399, status: "WANT_TO_WATCH" });
    expect(m.prisma.tVWatchlistEntry.create.mock.calls[0][0].data).toMatchObject({
      status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: false, notForMe: false, watching: false,
    });
  });

  it("writes flags that match the status on update", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(existingRow);
    await post({ tvShowId: 1399, status: "WANT_TO_WATCH" });
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[0][0].data).toMatchObject({
      status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: true, notForMe: false, watching: false,
    });
  });

  const existingRow = {
    id: "t1", userId: "u1", status: "WATCHED", rating: 3, inQueue: false, seen: true, notForMe: false, watching: false,
  };

  it("sets the status sent on an existing row but keeps its rating and progress when not sent", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(existingRow);
    await post({ tvShowId: 1399, status: "WANT_TO_WATCH" });
    const { data } = m.prisma.tVWatchlistEntry.update.mock.calls[0][0];
    expect(data).toMatchObject({ status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: true, notForMe: false, watching: false });
    expect(data).not.toHaveProperty("currentSeason");
    expect(data).not.toHaveProperty("currentEpisode");
    expect(data).not.toHaveProperty("review");
    expect(data).not.toHaveProperty("platform");
  });

  it("only writes the row while it is still as it was read", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(existingRow);
    await post({ tvShowId: 1399, status: "WANT_TO_WATCH" });
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[0][0].where).toMatchObject({
      id: "t1", userId: "u1", status: "WATCHED", rating: 3, inQueue: false, seen: true, notForMe: false, watching: false,
    });
  });

  it("retries when the row changed between the read and the write, instead of overwriting the change", async () => {
    // Read 1: queued, not seen. A second request (a double tap) then marks it "watching" before this write lands.
    const queued = { ...existingRow, status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: false };
    const watching = { ...queued, status: "WATCHING", watching: true };
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValueOnce(queued).mockResolvedValueOnce(watching);
    m.prisma.tVWatchlistEntry.update.mockRejectedValueOnce(staleWrite()).mockResolvedValueOnce({ id: "t1" });

    const res = await post({ tvShowId: 1399, rating: 3 });

    expect(res.status).toBe(201);
    expect(m.prisma.tVWatchlistEntry.findUnique).toHaveBeenCalledTimes(2);
    expect(m.prisma.tVWatchlistEntry.update).toHaveBeenCalledTimes(2);
    // The retry re-reads and keeps the "watching" flag from the change it would otherwise have lost.
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[1][0]).toMatchObject({
      where: { id: "t1", userId: "u1", status: "WATCHING", watching: true },
      data: { status: "WATCHING", watching: true, rating: 3, seen: true },
    });
    expect(m.prisma.tVWatchlistEntry.create).not.toHaveBeenCalled();
  });

  it("answers 409 when the row keeps changing under every attempt", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(existingRow);
    m.prisma.tVWatchlistEntry.update.mockRejectedValue(staleWrite());
    const res = await post({ tvShowId: 1399, rating: 2 });
    expect(res.status).toBe(409);
    expect(m.prisma.tVWatchlistEntry.update).toHaveBeenCalledTimes(3);
  });

  it("re-reads and updates when another request created the row first", async () => {
    // First read finds nothing, so this request creates; the other request's insert wins the race.
    m.prisma.tVWatchlistEntry.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...existingRow, status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: false, watching: false });
    m.prisma.tVWatchlistEntry.create.mockRejectedValueOnce(uniqueViolation());

    const res = await post({ tvShowId: 1399, rating: 3 });

    expect(res.status).toBe(201);
    expect(m.prisma.tVWatchlistEntry.create).toHaveBeenCalledTimes(1);
    expect(m.prisma.tVWatchlistEntry.update).toHaveBeenCalledTimes(1);
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[0][0].data).toMatchObject({ rating: 3, seen: true, inQueue: true });
  });

  it("creates a rated and queued show from the new fields", async () => {
    await post({ tvShowId: 1399, rating: 3, inQueue: true });
    expect(m.prisma.tVWatchlistEntry.create.mock.calls[0][0].data).toMatchObject({
      status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: true, notForMe: false, watching: false,
    });
  });

  it("a rating alone means seen, not queued", async () => {
    await post({ tvShowId: 1399, rating: 3 });
    expect(m.prisma.tVWatchlistEntry.create.mock.calls[0][0].data).toMatchObject({
      status: "WATCHED", rating: 3, inQueue: false, seen: true, notForMe: false, watching: false,
    });
  });

  it("answers 409 when the row changed before the delete", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue({ ...existingRow, status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: false });
    m.prisma.tVWatchlistEntry.deleteMany.mockResolvedValue({ count: 0 });
    expect((await post({ tvShowId: 1399, inQueue: false })).status).toBe(409);
  });

  it("returns the flags on the entry", async () => {
    m.prisma.tVWatchlistEntry.create.mockResolvedValue({ id: "t1", status: "WATCHED", rating: 2, inQueue: true, seen: true, notForMe: false, watching: false });
    const res = await post({ tvShowId: 1399, rating: 2 });
    // inconsistent stored flags (status says WATCHED) are re-derived from status + rating
    expect((await res.json()).entry).toMatchObject({ inQueue: false, seen: true, notForMe: false, watching: false });
  });

  it("rejects non-boolean flags and a flag-only request that leaves nothing", async () => {
    const bad = await post({ tvShowId: 1399, inQueue: "yes" });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toContain("inQueue");
    const empty = await post({ tvShowId: 1399, inQueue: false });
    expect(empty.status).toBe(400);
    expect(m.prisma.tVWatchlistEntry.create).not.toHaveBeenCalled();
    expect(m.prisma.tVWatchlistEntry.update).not.toHaveBeenCalled();
  });

  it("deletes an existing unseen show taken off the queue", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue({ ...existingRow, status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: false });
    m.prisma.tVWatchlistEntry.deleteMany.mockResolvedValue({ count: 1 });
    const res = await post({ tvShowId: 1399, inQueue: false });
    expect(await res.json()).toEqual({ deleted: true });
    expect(m.prisma.tVWatchlistEntry.deleteMany.mock.calls[0][0].where).toMatchObject({ id: "t1", userId: "u1" });
    expect(m.prisma.tVWatchlistEntry.create).not.toHaveBeenCalled();
    expect(m.prisma.tVWatchlistEntry.update).not.toHaveBeenCalled();
  });
});

describe("GET /api/tv/watchlist", () => {
  const get = (qs: string) => GET(new NextRequest(`http://localhost/api/tv/watchlist${qs}`));

  it.each([
    ["queue", { status: { in: ["WANT_TO_WATCH", "WATCHING"] } }],
    ["watching", { status: "WATCHING" }],
    ["notForMe", { status: "NOT_INTERESTED" }],
  ])("?list=%s filters for the signed-in user only", async (list, where) => {
    m.prisma.tVWatchlistEntry.findMany.mockResolvedValue([]);
    const res = await get(`?list=${list}`);
    expect(res.status).toBe(200);
    expect(m.prisma.tVWatchlistEntry.findMany.mock.calls[0][0].where).toEqual({ userId: "u1", ...where });
  });

  it("?list=rated lists rated titles first and returns the flags", async () => {
    m.prisma.tVWatchlistEntry.findMany.mockResolvedValue([
      { id: "a", status: "WATCHED", rating: null, inQueue: false, seen: false, notForMe: false, watching: false },
    ]);
    const res = await get("?list=rated");
    const arg = m.prisma.tVWatchlistEntry.findMany.mock.calls[0][0];
    expect(arg.where.userId).toBe("u1");
    expect(arg.orderBy[0]).toEqual({ rating: { sort: "desc", nulls: "last" } });
    // an un-backfilled WATCHED row reads as seen
    expect((await res.json()).entries[0]).toMatchObject({ seen: true, inQueue: false, notForMe: false, watching: false });
  });

  it("still takes ?status=, and rejects a bad list or both together", async () => {
    m.prisma.tVWatchlistEntry.findMany.mockResolvedValue([]);
    expect((await get("?status=WATCHING")).status).toBe(200);
    expect(m.prisma.tVWatchlistEntry.findMany.mock.calls[0][0].where).toEqual({ userId: "u1", status: "WATCHING" });
    expect((await get("?list=bogus")).status).toBe(400);
    expect((await get("?list=queue&status=WATCHING")).status).toBe(400);
  });
});
