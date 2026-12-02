import { beforeEach, describe, expect, it, vi } from "vitest";
import { movieRows, tvRows, fakeFindMany } from "../../lib/__fixtures__/listEntries";

// Golden tests for "Rate it or queue it" (spec docs/specs/rate-or-queue.md §6, task 1): the
// recommendation routes that read list rows, run over every status x rating combination, with
// the JSON they return snapshotted. If a later task changes how list rows are stored, these
// must not move. Auth, Prisma and TMDB are mocked: no network, no database.
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: {
    user: { findUnique: vi.fn() },
    watchlistEntry: { findMany: vi.fn(), count: vi.fn() },
    tVWatchlistEntry: { findMany: vi.fn() },
  },
  tmdb: {
    discover: vi.fn(),
    getTitleMoodFacts: vi.fn(),
    getMovieRecommendations: vi.fn(),
    getSimilarMovies: vi.fn(),
    discoverHiddenGems: vi.fn(),
    getTVRecommendations: vi.fn(),
    getSimilarTVShows: vi.fn(),
    discoverHiddenGemTV: vi.fn(),
    getTrendingTV: vi.fn(),
    getTrending: vi.fn(),
    getByGenre: vi.fn(),
  },
}));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/db", () => ({ prisma: m.prisma }));
vi.mock("@/lib/tmdb", () => ({ tmdb: m.tmdb }));
// The Vitest setup has no "@/" alias, so map the pure helpers to the real modules.
vi.mock("@/lib/apiGuard", () => import("../../lib/apiGuard"));
vi.mock("@/lib/rateLimit", () => import("../../lib/rateLimit"));
vi.mock("@/lib/providers", () => import("../../lib/providers"));
vi.mock("@/lib/concurrency", () => import("../../lib/concurrency"));
vi.mock("@/lib/moodPicker", () => import("../../lib/moodPicker"));
vi.mock("@/lib/discoverPaging", () => import("../../lib/discoverPaging"));
vi.mock("@/lib/contextualFeed", () => import("../../lib/contextualFeed"));

import { GET as moodPicks } from "./mood-picks/route";
import { GET as moviesRecommended } from "./movies/recommended/route";
import { GET as tvRecommended } from "./tv/recommended/route";
import { GET as moviesContextual } from "./movies/contextual/route";

const movie = (id: number, genres: number[] = [18]) => ({
  id, title: `M${id}`, poster_path: `/m${id}.jpg`, release_date: "2022-01-01", overview: "",
  popularity: 10 + (id % 9), vote_average: 6 + (id % 4), vote_count: 100 + (id % 7) * 600, genre_ids: genres,
});
const show = (id: number, genres: number[] = [18]) => ({
  id, name: `S${id}`, poster_path: `/s${id}.jpg`, first_air_date: "2022-01-01", overview: "",
  popularity: 10 + (id % 9), vote_average: 6 + (id % 4), vote_count: 100 + (id % 7) * 600, genre_ids: genres,
});
const envelope = (results: unknown[]) => ({ results, page: 1, total_pages: 1, total_results: results.length });

const request = (path: string, query = "") => {
  const url = new URL(`http://localhost${path}?${query}`);
  return { nextUrl: url, url: url.toString(), signal: new AbortController().signal } as never;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  m.auth.mockResolvedValue({ user: { id: "me" } });
  m.prisma.user.findUnique.mockResolvedValue({ streamingServices: [] });
  m.prisma.watchlistEntry.findMany.mockImplementation(fakeFindMany(movieRows("me")));
  m.prisma.tVWatchlistEntry.findMany.mockImplementation(fakeFindMany(tvRows("me")));
  m.prisma.watchlistEntry.count.mockImplementation(
    async ({ where }: { where: { rating: { gte: number } } }) =>
      movieRows("me").filter((r) => (r.rating ?? -1) >= where.rating.gte).length
  );

  // Deterministic TMDB: each seed id recommends a handful of titles that overlap between seeds
  // (so scores add up), and some are titles already on the list (so excludes matter).
  const recs = (id: number) => [id + 1, id + 2, id + 3, id + 4, 1000 + (id % 20)];
  m.tmdb.getMovieRecommendations.mockImplementation(async (id: number) =>
    envelope(recs(id).map((x, i) => movie(x, [[18], [28], [35], [27, 53], [878]][i % 5])))
  );
  m.tmdb.getSimilarMovies.mockImplementation(async (id: number) =>
    envelope([id + 2, id + 5, id + 7].map((x) => movie(x, [35])))
  );
  m.tmdb.discoverHiddenGems.mockImplementation(async (genres: number[]) =>
    envelope([3001, 3002, 3003].map((x, i) => movie(x, [genres[i % genres.length]])))
  );
  m.tmdb.getTVRecommendations.mockImplementation(async (id: number) =>
    envelope(recs(id).map((x, i) => show(x + 5000, [[18], [10759], [35], [10765], [9648]][i % 5])))
  );
  m.tmdb.getSimilarTVShows.mockImplementation(async (id: number) =>
    envelope([id + 2, id + 5, id + 7].map((x) => show(x + 5000, [35])))
  );
  m.tmdb.discoverHiddenGemTV.mockImplementation(async (genres: number[]) =>
    envelope([4001, 4002, 4003].map((x, i) => show(x, [genres[i % genres.length]])))
  );
  m.tmdb.getTrendingTV.mockResolvedValue(envelope([show(6001), show(6002)]));
  m.tmdb.getTrending.mockResolvedValue(envelope([movie(7001), movie(7002)]));
  m.tmdb.getByGenre.mockResolvedValue(envelope([movie(7101, [35]), movie(7102, [18])]));
  m.tmdb.discover.mockImplementation(async (type: "movie" | "tv") => {
    const base = type === "movie" ? 1000 : 2000; // some listed titles, some new
    const make = type === "movie" ? movie : show;
    const items = Array.from({ length: 20 }, (_, i) => make(base + 8 * i, [[18], [35], [28], [10765]][i % 4]));
    return { total_results: 20, results: items };
  });
  m.tmdb.getTitleMoodFacts.mockImplementation(async (media: "movie" | "tv", id: number) => ({
    id, title: `${media} ${id}`, posterPath: `/p${id}.jpg`, date: "2022-01-01", overview: "",
    popularity: 10, voteAverage: 7, voteCount: 1000, genreIds: [18], runtime: 100, providerIds: [],
  }));
});

describe("recommendation routes, golden", () => {
  it("GET /api/mood-picks: the pool, the want list returned whole, and what is excluded", async () => {
    const res = await moodPicks(request("/api/mood-picks", "media=both"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchSnapshot();
    // Want-to-watch rows (and only those) come back as the watchlist; everything else is excluded
    const wanted = new Set(Object.keys(body.watchlist));
    const rows = [
      ...movieRows("me").map((r) => ({ key: `movie-${r.movieId}`, status: r.status })),
      ...tvRows("me").map((r) => ({ key: `tv-${r.tvShowId}`, status: r.status })),
    ];
    for (const r of rows) {
      expect(wanted.has(r.key)).toBe(r.status === "WANT_TO_WATCH");
      expect(body.exclude.includes(r.key)).toBe(r.status !== "WANT_TO_WATCH");
    }
  });

  it("GET /api/mood-picks: movies only and TV only", async () => {
    for (const media of ["movie", "tv"]) {
      const body = await (await moodPicks(request("/api/mood-picks", `media=${media}`))).json();
      expect(body).toMatchSnapshot(media);
    }
  });

  it("GET /api/movies/recommended: seeds, genre weights, 👎 penalties and excludes", async () => {
    const res = await moviesRecommended(request("/api/movies/recommended", "page=1"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchSnapshot();
    // Which rows seed it: every rating >= 2 (including 4 and 999 today): 4 values x 3 statuses = 12, under the cap of 15
    expect(m.tmdb.getMovieRecommendations).toHaveBeenCalledTimes(12);
    expect(m.tmdb.getSimilarMovies).toHaveBeenCalledTimes(10);
    expect(m.tmdb.getMovieRecommendations.mock.calls.map((c) => c[0])).toMatchSnapshot("movie seeds");
  });

  it("GET /api/movies/recommended: nothing rated positively gives an empty, unpersonalised answer", async () => {
    m.prisma.watchlistEntry.findMany.mockImplementation(
      fakeFindMany(movieRows("me").filter((r) => r.rating === null || r.rating <= 1))
    );
    expect(await (await moviesRecommended(request("/api/movies/recommended", "page=1"))).json()).toEqual({
      results: [],
      personalized: false,
    });
  });

  it("GET /api/tv/recommended: seeds, genre weights, 👎 penalties and excludes", async () => {
    const res = await tvRecommended(request("/api/tv/recommended", "page=1"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchSnapshot();
    expect(m.tmdb.getTVRecommendations.mock.calls.map((c) => c[0])).toMatchSnapshot("tv seeds");
  });

  it("GET /api/tv/recommended: nothing rated positively falls back to trending", async () => {
    m.prisma.tVWatchlistEntry.findMany.mockImplementation(
      fakeFindMany(tvRows("me").filter((r) => r.rating === null))
    );
    expect(await (await tvRecommended(request("/api/tv/recommended", "page=1"))).json()).toMatchSnapshot();
  });

  it("GET /api/movies/contextual: personalised only when something is rated 2 or more", async () => {
    const hour = "hour=20";
    const rated = await (await moviesContextual(request("/api/movies/contextual", `page=1&${hour}`))).json();
    expect(rated).toMatchSnapshot("with ratings");
    expect(m.prisma.watchlistEntry.count).toHaveBeenCalledWith({ where: { userId: "me", rating: { gte: 2 } } });

    m.prisma.watchlistEntry.count.mockResolvedValue(0);
    const none = await (await moviesContextual(request("/api/movies/contextual", `page=1&${hour}`))).json();
    expect(none).toMatchSnapshot("no ratings");
  });
});
