import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: {
    watchlistEntry: { findMany: vi.fn() },
    tVWatchlistEntry: { findMany: vi.fn() },
    rateSkip: { findMany: vi.fn() },
  },
  tmdb: { getMovieRecommendations: vi.fn(), getTVRecommendations: vi.fn(), discover: vi.fn() },
}));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/db", () => ({ prisma: m.prisma }));
vi.mock("@/lib/tmdb", () => ({ tmdb: m.tmdb }));
vi.mock("@/lib/rateQueue", () => import("../../../../lib/rateQueue"));

import { NextRequest } from "next/server";
import { GET } from "./route";

const get = (qs = "") => GET(new NextRequest(`http://localhost/api/rate/queue${qs}`));
const movieRow = (id: number, status: string, rating: number | null) => ({
  status,
  rating,
  watchedAt: null,
  addedAt: new Date("2026-01-01"),
  movie: { id, title: `M${id}`, posterPath: null, releaseDate: "1990-01-01", overview: "o" },
});

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "u1" } });
  m.prisma.watchlistEntry.findMany.mockResolvedValue([]);
  m.prisma.tVWatchlistEntry.findMany.mockResolvedValue([]);
  m.prisma.rateSkip.findMany.mockResolvedValue([]);
  m.tmdb.getMovieRecommendations.mockResolvedValue({ results: [] });
  m.tmdb.getTVRecommendations.mockResolvedValue({ results: [] });
  m.tmdb.discover.mockImplementation(async (media: string) => ({
    results: [media === "movie" ? { id: 1, title: "Listed", poster_path: null, vote_count: 9 } : { id: 2, name: "Show", poster_path: null, vote_count: 9 }, { id: 3, title: "Skipped", poster_path: null, vote_count: 8 }].filter(
      (r) => (media === "movie" ? "title" in r : "name" in r) || r.id === 3,
    ),
    total_pages: 5,
  }));
});

describe("GET /api/rate/queue", () => {
  it("401 when signed out", async () => {
    m.auth.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
  });

  it("400 for a cursor we didn't make, without touching the database", async () => {
    expect((await get("?cursor=junk!!")).status).toBe(400);
    expect(m.prisma.watchlistEntry.findMany).not.toHaveBeenCalled();
  });

  it("scopes every query to the session user", async () => {
    await get();
    expect(m.prisma.watchlistEntry.findMany.mock.calls[0][0].where).toEqual({ userId: "u1" });
    expect(m.prisma.tVWatchlistEntry.findMany.mock.calls[0][0].where).toEqual({ userId: "u1" });
    expect(m.prisma.rateSkip.findMany.mock.calls[0][0].where).toEqual({ userId: "u1" });
  });

  it("shows seen-not-rated titles first and hides listed and skipped titles", async () => {
    m.prisma.watchlistEntry.findMany.mockResolvedValue([movieRow(10, "WATCHED", null), movieRow(1, "WANT_TO_WATCH", null), movieRow(11, "WATCHED", 3)]);
    m.prisma.rateSkip.findMany.mockResolvedValue([{ mediaType: "MOVIE", tmdbId: 3 }]);
    const body = await (await get()).json();
    const keys = body.items.map((i: { mediaType: string; id: number }) => `${i.mediaType}:${i.id}`);
    expect(keys[0]).toBe("movie:10");
    expect(body.items[0].reason).toBe("Seen, not rated");
    expect(keys).not.toContain("movie:1"); // queued
    expect(keys).not.toContain("movie:11"); // rated
    expect(keys).not.toContain("movie:3"); // skipped
    expect(keys).toContain("tv:2");
  });

  it("uses at most 5 recommendation calls plus one discover page per type", async () => {
    m.prisma.watchlistEntry.findMany.mockResolvedValue(Array.from({ length: 9 }, (_, i) => movieRow(100 + i, "WATCHED", 3)));
    await get();
    expect(m.tmdb.getMovieRecommendations).toHaveBeenCalledTimes(5);
    expect(m.tmdb.discover).not.toHaveBeenCalled();
  });
});
