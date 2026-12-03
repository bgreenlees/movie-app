import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: {
    watchlistEntry: { findUnique: vi.fn(), create: vi.fn(), findMany: vi.fn() },
    movie: { findUnique: vi.fn(), create: vi.fn() },
  },
}));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/db", () => ({ prisma: m.prisma }));
vi.mock("@/lib/tmdb", () => ({ tmdb: { getMovieDetails: vi.fn() } }));
// The Vitest setup has no "@/" alias, so map the pure helpers to the real modules.
vi.mock("@/lib/validation", () => import("../../../lib/validation"));
vi.mock("@/lib/entryState", () => import("../../../lib/entryState"));
vi.mock("@/lib/listRequest", () => import("../../../lib/listRequest"));

import { NextRequest } from "next/server";
import { GET, POST } from "./route";

const post = (body: unknown) =>
  POST(new Request("http://localhost/api/watchlist", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }) as never);

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "u1" } });
  m.prisma.watchlistEntry.findUnique.mockResolvedValue(null);
  m.prisma.movie.findUnique.mockResolvedValue({ id: 550 });
  m.prisma.watchlistEntry.create.mockResolvedValue({ id: "e1" });
});

describe("POST /api/watchlist validation", () => {
  it.each([
    ["rating 999", { movieId: 550, rating: 999 }, "rating"],
    ["1 MB review", { movieId: 550, review: "a".repeat(1_000_000) }, "review"],
    ["movieId abc", { movieId: "abc" }, "movieId"],
    ["missing movieId", {}, "movieId"],
    ["unknown status", { movieId: 550, status: "BOGUS" }, "status"],
    ["long platform", { movieId: 550, platform: "a".repeat(51) }, "platform"],
    ["long watchType", { movieId: 550, watchType: "a".repeat(51) }, "watchType"],
    ["invalid JSON", "{", "JSON"],
  ])("returns 400 for %s without touching the database", async (_n, body, field) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain(field);
    expect(m.prisma.watchlistEntry.create).not.toHaveBeenCalled();
  });

  it("saves what the UI sends (nulls for cleared fields)", async () => {
    const res = await post({ movieId: 550, status: "WATCHED", platform: null, watchType: null, rating: 3, review: null });
    expect(res.status).toBe(201);
    expect(m.prisma.watchlistEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ movieId: 550, status: "WATCHED", rating: 3, review: null, platform: null }) })
    );
  });

  it("defaults status to WANT_TO_WATCH", async () => {
    await post({ movieId: 550 });
    expect(m.prisma.watchlistEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "WANT_TO_WATCH", inQueue: true, seen: false, notForMe: false }) })
    );
  });

  it("stores the flags that match the status and rating sent", async () => {
    await post({ movieId: 550, status: "NOT_INTERESTED", rating: 1 });
    expect(m.prisma.watchlistEntry.create.mock.calls[0][0].data).toMatchObject({
      status: "NOT_INTERESTED", rating: 1, inQueue: false, seen: true, notForMe: true,
    });
    await post({ movieId: 550, status: "WATCHED" });
    expect(m.prisma.watchlistEntry.create.mock.calls[1][0].data).toMatchObject({
      status: "WATCHED", rating: null, inQueue: false, seen: true, notForMe: false,
    });
  });
});

describe("POST /api/watchlist new fields", () => {
  const created = () => m.prisma.watchlistEntry.create.mock.calls[0][0].data;

  it("still adds to the queue when only movieId is sent", async () => {
    expect((await post({ movieId: 550 })).status).toBe(201);
    expect(created()).toMatchObject({ status: "WANT_TO_WATCH", inQueue: true, seen: false, notForMe: false, watchedAt: null });
  });

  it("a rating alone means seen, not queued (the legacy status path is separate)", async () => {
    await post({ movieId: 550, rating: 3 });
    expect(created()).toMatchObject({ status: "WATCHED", rating: 3, inQueue: false, seen: true, notForMe: false });
    expect(created().watchedAt).toBeInstanceOf(Date);
  });

  it("a rating with an explicit status keeps the status", async () => {
    await post({ movieId: 550, rating: 3, status: "WANT_TO_WATCH" });
    expect(created()).toMatchObject({ status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: true });
  });

  it("rated and queued at once", async () => {
    await post({ movieId: 550, rating: 3, inQueue: true });
    expect(created()).toMatchObject({ status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: true });
    expect(created().watchedAt).toBeInstanceOf(Date);
  });

  it("seen only is Watched, not queued", async () => {
    await post({ movieId: 550, seen: true });
    expect(created()).toMatchObject({ status: "WATCHED", inQueue: false, seen: true });
  });

  it("notForMe only", async () => {
    await post({ movieId: 550, notForMe: true });
    expect(created()).toMatchObject({ status: "NOT_INTERESTED", notForMe: true, inQueue: false });
  });

  it("returns 400 for bad flags, rating 4, or flags that leave nothing", async () => {
    for (const body of [{ movieId: 550, inQueue: "yes" }, { movieId: 550, rating: 4 }, { movieId: 550, inQueue: false }]) {
      expect((await post(body)).status).toBe(400);
    }
    expect(m.prisma.watchlistEntry.create).not.toHaveBeenCalled();
  });
});

describe("GET /api/watchlist", () => {
  const get = (qs: string) => GET(new NextRequest(`http://localhost/api/watchlist${qs}`));
  const where = () => m.prisma.watchlistEntry.findMany.mock.calls[0][0].where;
  beforeEach(() => m.prisma.watchlistEntry.findMany.mockResolvedValue([]));

  it("defaults to the want list, as before", async () => {
    await get("");
    expect(where()).toEqual({ userId: "u1", status: "WANT_TO_WATCH" });
  });

  it("?status= still works", async () => {
    await get("?status=NOT_INTERESTED");
    expect(where()).toEqual({ userId: "u1", status: "NOT_INTERESTED" });
  });

  it("?list=queue and ?list=notForMe", async () => {
    await get("?list=queue");
    expect(where()).toEqual({ userId: "u1", status: "WANT_TO_WATCH" });
    m.prisma.watchlistEntry.findMany.mockClear();
    await get("?list=notForMe");
    expect(where()).toEqual({ userId: "u1", status: "NOT_INTERESTED" });
  });

  it("?list=rated: seen titles, rated first, flags returned", async () => {
    m.prisma.watchlistEntry.findMany.mockResolvedValue([
      { id: "a", status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: true, notForMe: false },
    ]);
    const res = await get("?list=rated");
    const arg = m.prisma.watchlistEntry.findMany.mock.calls[0][0];
    expect(arg.where.userId).toBe("u1");
    expect(arg.where.OR).toContainEqual({ seen: true });
    expect(arg.orderBy[0]).toEqual({ rating: { sort: "desc", nulls: "last" } });
    expect((await res.json()).entries[0]).toMatchObject({ inQueue: true, seen: true, notForMe: false });
  });

  it.each(["?list=bogus", "?list=watching", "?list=queue&status=WATCHED", "?status=BOGUS"])("%s is a 400", async (qs) => {
    expect((await get(qs)).status).toBe(400);
    expect(m.prisma.watchlistEntry.findMany).not.toHaveBeenCalled();
  });
});
