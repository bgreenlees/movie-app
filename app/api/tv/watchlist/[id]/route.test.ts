import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: { tVWatchlistEntry: { findUnique: vi.fn(), update: vi.fn(), deleteMany: vi.fn() } },
}));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/db", () => ({ prisma: m.prisma }));
vi.mock("@/lib/validation", () => import("../../../../../lib/validation"));
vi.mock("@/lib/entryState", () => import("../../../../../lib/entryState"));
vi.mock("@/lib/listRequest", () => import("../../../../../lib/listRequest"));

import { PATCH } from "./route";

const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/tv/watchlist/t1", { method: "PATCH", body: JSON.stringify(body) }) as never, {
    params: Promise.resolve({ id: "t1" }),
  });

// A stored row, already backfilled: watching, not rated.
const row = (over: Record<string, unknown> = {}) => ({
  id: "t1", userId: "u1", status: "WATCHING", rating: null, inQueue: true, seen: false, notForMe: false, watching: true, ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "u1" } });
  m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(row());
  m.prisma.tVWatchlistEntry.update.mockResolvedValue({ id: "t1" });
});

describe("PATCH /api/tv/watchlist/[id] validation", () => {
  it.each([
    ["rating 999", { rating: 999 }, "rating"],
    ["1 MB review", { review: "a".repeat(1_000_000) }, "review"],
    ["unknown status", { status: "BOGUS" }, "status"],
    ["season 501", { currentSeason: 501 }, "currentSeason"],
    ["episode 1.5", { currentEpisode: 1.5 }, "currentEpisode"],
  ])("returns 400 for %s", async (_n, body, field) => {
    const res = await patch(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain(field);
    expect(m.prisma.tVWatchlistEntry.update).not.toHaveBeenCalled();
  });

  it("updates progress and clears with null", async () => {
    const res = await patch({ currentSeason: 3, currentEpisode: null, rating: null });
    expect(res.status).toBe(200);
    expect(m.prisma.tVWatchlistEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          currentSeason: 3, currentEpisode: null, rating: null,
          status: "WATCHING", inQueue: true, seen: false, notForMe: false, watching: true,
        },
      })
    );
  });

  it("rating a show you're watching keeps it Watching, now seen", async () => {
    await patch({ rating: 2 });
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[0][0].data).toEqual({
      rating: 2, status: "WATCHING", inQueue: true, seen: true, notForMe: false, watching: true,
    });
  });

  it("Watching to Finished clears the queue flags", async () => {
    await patch({ status: "WATCHED" });
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[0][0].data).toEqual({
      status: "WATCHED", rating: null, inQueue: false, seen: true, notForMe: false, watching: false,
    });
  });

  it("leaves status and flags alone for a progress-only update", async () => {
    await patch({ currentEpisode: 4 });
    const { where, data } = m.prisma.tVWatchlistEntry.update.mock.calls[0][0];
    expect(data).toEqual({ currentEpisode: 4 });
    expect(where).toEqual({ id: "t1", userId: "u1" });
  });

  it("guards the write on the row as read", async () => {
    await patch({ status: "NOT_INTERESTED" });
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[0][0].where).toEqual({
      id: "t1", userId: "u1", status: "WATCHING", rating: null, inQueue: true, seen: false, notForMe: false, watching: true,
    });
  });
});

describe("PATCH /api/tv/watchlist/[id] new fields", () => {
  it("rates a show you're watching and keeps it in progress", async () => {
    await patch({ rating: 2 });
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[0][0].data).toMatchObject({ status: "WATCHING", rating: 2, watching: true, inQueue: true, seen: true });
  });

  it("watching: false with the queue kept goes back to want to watch", async () => {
    await patch({ watching: false });
    expect(m.prisma.tVWatchlistEntry.update.mock.calls[0][0].data).toMatchObject({ status: "WANT_TO_WATCH", watching: false, inQueue: true });
  });

  it("taking an unseen show off the queue deletes it", async () => {
    m.prisma.tVWatchlistEntry.deleteMany.mockResolvedValue({ count: 1 });
    const res = await patch({ inQueue: false });
    expect(await res.json()).toEqual({ deleted: true });
    expect(m.prisma.tVWatchlistEntry.deleteMany.mock.calls[0][0].where).toMatchObject({ id: "t1", userId: "u1", watching: true });
    expect(m.prisma.tVWatchlistEntry.update).not.toHaveBeenCalled();
  });

  it("rejects non-boolean flags and rating 5", async () => {
    for (const body of [{ watching: "yes" }, { inQueue: 0 }, { rating: 5 }]) expect((await patch(body)).status).toBe(400);
  });

  it("another user's row is a 404 for the new fields too", async () => {
    m.prisma.tVWatchlistEntry.findUnique.mockResolvedValue(row({ userId: "other" }));
    expect((await patch({ inQueue: false })).status).toBe(404);
    expect(m.prisma.tVWatchlistEntry.deleteMany).not.toHaveBeenCalled();
  });
});
