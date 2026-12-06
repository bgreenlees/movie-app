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

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "u1" } });
  m.prisma.tVShow.findUnique.mockResolvedValue({ id: 1399 });
  m.prisma.tVWatchlistEntry.create.mockResolvedValue({ id: "t1" });
  m.prisma.tVWatchlistEntry.update.mockResolvedValue({ id: "t1" });
  m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(null);
});

const staleError = (code: string) => Object.assign(new Error(code), { code });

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

  it("writes flags that match the status, on create and on update", async () => {
    const want = { status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: false, notForMe: false, watching: false };
    await post({ tvShowId: 1399, status: "WANT_TO_WATCH" });
    expect(m.prisma.tVWatchlistEntry.create.mock.calls[0][0].data).toMatchObject(want);
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue({ id: "t1", userId: "u1", status: "NOT_INTERESTED", rating: null, inQueue: false, seen: false, notForMe: true, watching: false });
    await post({ tvShowId: 1399, status: "WANT_TO_WATCH" });
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[0][0].data).toMatchObject(want);
  });

  const existingRow = {
    id: "t1", userId: "u1", status: "WATCHED", rating: 3, inQueue: false, seen: true, notForMe: false, watching: false,
  };

  it("sets the status sent on an existing row but keeps its rating and progress when not sent", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(existingRow);
    await post({ tvShowId: 1399, status: "WANT_TO_WATCH" });
    const { data: update } = m.prisma.tVWatchlistEntry.update.mock.calls[0][0];
    expect(update).toMatchObject({ status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: true, notForMe: false, watching: false });
    expect(update).not.toHaveProperty("currentSeason");
    expect(update).not.toHaveProperty("currentEpisode");
    expect(update).not.toHaveProperty("review");
    expect(update).not.toHaveProperty("platform");
  });

  it("creates a rated and queued show from the new fields", async () => {
    await post({ tvShowId: 1399, rating: 3, inQueue: true });
    const { data: create } = m.prisma.tVWatchlistEntry.create.mock.calls[0][0];
    expect(create).toMatchObject({ status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: true, notForMe: false, watching: false });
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

describe("POST /api/tv/watchlist concurrent writes", () => {
  const row = { id: "t1", userId: "u1", status: "WATCHED", rating: 3, inQueue: false, seen: true, notForMe: false, watching: false };

  it("only updates the row if it is still as read", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(row);
    m.prisma.tVWatchlistEntry.update.mockResolvedValue(row);
    await post({ tvShowId: 1399, inQueue: true });
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[0][0].where).toMatchObject({
      id: "t1", userId: "u1", status: "WATCHED", rating: 3, inQueue: false, seen: true, notForMe: false, watching: false,
    });
  });

  it("re-reads and retries when the row changed between read and write, so no flag is lost", async () => {
    const changed = { ...row, rating: 5 };
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValueOnce(row).mockResolvedValueOnce(changed);
    m.prisma.tVWatchlistEntry.update
      .mockRejectedValueOnce(staleError("P2025"))
      .mockResolvedValueOnce({ ...changed, inQueue: true });
    const res = await post({ tvShowId: 1399, inQueue: true });
    expect(res.status).toBe(201);
    expect(m.prisma.tVWatchlistEntry.update).toHaveBeenCalledTimes(2);
    // the retry is computed from the fresh row: the other request's rating is kept
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[1][0].data).toMatchObject({ inQueue: true, seen: true, rating: 5 });
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[1][0].where).toMatchObject({ rating: 5 });
  });

  it("retries when a concurrent request created the row first", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(row);
    m.prisma.tVWatchlistEntry.create.mockRejectedValueOnce(staleError("P2002"));
    m.prisma.tVWatchlistEntry.update.mockResolvedValue(row);
    const res = await post({ tvShowId: 1399, inQueue: true });
    expect(res.status).toBe(201);
    expect(m.prisma.tVWatchlistEntry.update).toHaveBeenCalledTimes(1);
  });

  it("retries the delete when the row changed before it, then succeeds", async () => {
    const queued = { ...row, status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: false };
    const changed = { ...queued, notForMe: false, watching: false, status: "WANT_TO_WATCH", rating: null, id: "t1" };
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValueOnce(queued).mockResolvedValueOnce(changed);
    m.prisma.tVWatchlistEntry.deleteMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    const res = await post({ tvShowId: 1399, inQueue: false });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    expect(m.prisma.tVWatchlistEntry.findUnique).toHaveBeenCalledTimes(2);
    expect(m.prisma.tVWatchlistEntry.deleteMany).toHaveBeenCalledTimes(2);
    expect(m.prisma.tVWatchlistEntry.create).not.toHaveBeenCalled();
    expect(m.prisma.tVWatchlistEntry.update).not.toHaveBeenCalled();
  });

  it("answers 409 when the row keeps changing", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(row);
    m.prisma.tVWatchlistEntry.update.mockRejectedValue(staleError("P2025"));
    expect((await post({ tvShowId: 1399, inQueue: true })).status).toBe(409);
  });

  it("does not swallow other database errors", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(row);
    m.prisma.tVWatchlistEntry.update.mockRejectedValue(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post({ tvShowId: 1399, inQueue: true })).status).toBe(500);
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
