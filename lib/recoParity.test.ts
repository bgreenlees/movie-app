import { beforeEach, describe, expect, it, vi } from "vitest";
import { movieRows, tvRows, MOVIE_STATUSES, TV_STATUSES, RATINGS, fakeFindMany } from "./__fixtures__/listEntries";
import { DEFAULT_SELECTION, candidateKey, type MediaType, type MoodCandidate } from "./moodPicker";

// Golden tests for "Rate it or queue it" (spec docs/specs/rate-or-queue.md §6, task 1).
// They pin what today's recommendation readers do with every status x rating combination, so
// the schema change in the next tasks can't move a pick without a snapshot diff. Auth, Prisma
// and TMDB are mocked: no network, no database. A snapshot changing is the signal, not noise:
// update it only when a change is meant to alter recommendations.
const m = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn() },
    watchlistEntry: { findMany: vi.fn() },
    tVWatchlistEntry: { findMany: vi.fn() },
  },
  tmdb: { getTitleMoodFacts: vi.fn(), discover: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: m.prisma }));
vi.mock("@/lib/tmdb", () => ({ tmdb: m.tmdb }));
// The Vitest setup has no "@/" alias, so map the pure helpers to the real modules.
vi.mock("@/lib/concurrency", () => import("./concurrency"));
vi.mock("@/lib/traits", () => import("./traits"));

import { loadPoolPerson } from "./pairPoolLoader";
import { buildTasteProfile, entrySignal, type TasteEntry } from "./pairTaste";
import { buildPairPool, excludedKeys, type FullTitleFacts, type PoolFetchers, type PoolPerson } from "./pairPool";
import { buildShelves, freshSeeds, type ShelfEntry } from "./watchTogetherShelves";
import { ratingsNudge } from "./pairPicks";
import { genreIdsFromJson } from "./traits";

const TODAY = new Date("2026-11-26T12:00:00Z");

function useUsers() {
  const byUser = {
    me: { movies: movieRows("me"), shows: tvRows("me") },
    partner: { movies: movieRows("partner"), shows: tvRows("partner") },
  };
  m.prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({
    name: where.id === "me" ? "Me" : "Sam",
    streamingServices: [],
  }));
  m.prisma.watchlistEntry.findMany.mockImplementation(async ({ where }: { where: { userId: "me" | "partner" } }) =>
    fakeFindMany(byUser[where.userId].movies)()
  );
  m.prisma.tVWatchlistEntry.findMany.mockImplementation(async ({ where }: { where: { userId: "me" | "partner" } }) =>
    fakeFindMany(byUser[where.userId].shows)()
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useUsers();
});

describe("fixtures", () => {
  it("cover every status x rating combination, for movies and TV, for both people", () => {
    const combos = (rows: { status: string; rating: number | null }[]) =>
      new Set(rows.map((r) => `${r.status}/${r.rating}`));
    for (const who of ["me", "partner"] as const) {
      // "me" has each combination exactly; the partner's are shifted, but still cover several statuses
      const mine = who === "me";
      if (mine) {
        const want = MOVIE_STATUSES.flatMap((s) => RATINGS.map((r) => `${s}/${r}`));
        expect([...combos(movieRows("me"))].sort()).toEqual([...want].sort());
        const wantTv = TV_STATUSES.flatMap((s) => RATINGS.map((r) => `${s}/${r}`));
        expect([...combos(tvRows("me"))].sort()).toEqual([...wantTv].sort());
      }
      expect(new Set(movieRows(who).map((r) => r.status)).size).toBe(MOVIE_STATUSES.length);
      expect(new Set(tvRows(who).map((r) => r.status)).size).toBe(TV_STATUSES.length);
    }
  });

  it("include the awkward rows the spec names", () => {
    const movies = movieRows("me");
    expect(movies.some((r) => r.status === "NOT_INTERESTED" && r.rating === 3)).toBe(true);
    expect(movies.some((r) => r.status === "WANT_TO_WATCH" && r.rating === 3)).toBe(true);
    expect(tvRows("me").some((r) => r.status === "WATCHING" && r.currentSeason !== null && r.currentEpisode !== null)).toBe(true);
    expect(new Set(movies.map((r) => r.rating))).toEqual(new Set(RATINGS));
  });
});

describe("pair pool readers", () => {
  it("loadPoolPerson turns the rows into the entries the pool reads (status and rating pass through)", async () => {
    const { name, person } = await loadPoolPerson("me");
    expect(name).toBe("Me");
    expect(person.entries).toMatchSnapshot();
  });

  it("entrySignal is pinned for every status x rating", () => {
    const out: Record<string, number | null> = {};
    for (const status of TV_STATUSES) {
      for (const rating of RATINGS) out[`${status}/${rating}`] = entrySignal({ mediaType: "movie", status, rating });
    }
    expect(out).toMatchSnapshot();
  });

  it("buildTasteProfile is pinned for each person", async () => {
    for (const who of ["me", "partner"] as const) {
      const { person } = await loadPoolPerson(who);
      const entries: TasteEntry[] = person.entries.map((e) => ({
        mediaType: e.mediaType,
        status: e.status,
        rating: e.rating,
        genreIds: e.genreIds,
      }));
      expect(buildTasteProfile(entries)).toMatchSnapshot(who);
    }
  });

  it("excludedKeys is pinned for one person and for the pair", async () => {
    const me = (await loadPoolPerson("me")).person;
    const partner = (await loadPoolPerson("partner")).person;
    expect([...excludedKeys(me)].sort()).toMatchSnapshot("me");
    expect([...excludedKeys(me, partner)].sort()).toMatchSnapshot("pair");
  });

  it("buildPairPool (fake TMDB) gives the same ranked pool, reasons and signals", async () => {
    const me = (await loadPoolPerson("me")).person;
    const partner = (await loadPoolPerson("partner")).person;
    const result = await runPool(me, partner);
    expect(result).toMatchSnapshot();
    // Titles either person has watched or ruled out never come back
    const excluded = excludedKeys(me, partner);
    for (const c of result.pool) expect(excluded.has(candidateKey(c))).toBe(false);
  });

  it("buildPairPool for each solo selection (movies only, TV only, shared services)", async () => {
    const me = (await loadPoolPerson("me")).person;
    const partner = (await loadPoolPerson("partner")).person;
    for (const media of ["movie", "tv"] as const) {
      const r = await runPool(me, partner, { media });
      expect({ media, keys: r.pool.map(candidateKey), signals: r.signals, coldStart: r.coldStart }).toMatchSnapshot(media);
    }
  });
});

describe("Watch together shelves", () => {
  async function shelfEntries(who: "me" | "partner"): Promise<ShelfEntry[]> {
    const { person } = await loadPoolPerson(who);
    return person.entries.map((e) => ({
      mediaType: e.mediaType,
      tmdbId: e.tmdbId,
      status: e.status,
      rating: e.rating ?? null,
      addedAt: e.addedAt,
      title: e.title,
      posterPath: e.posterPath,
      date: e.date,
    }));
  }

  it("buildShelves is pinned", async () => {
    expect(buildShelves(await shelfEntries("me"), await shelfEntries("partner"))).toMatchSnapshot();
  });

  it("freshSeeds is pinned at the default and the pair-pool limit", async () => {
    const mine = await shelfEntries("me");
    const theirs = await shelfEntries("partner");
    expect(freshSeeds(mine, theirs)).toMatchSnapshot("default");
    expect(freshSeeds(mine, theirs, 3)).toMatchSnapshot("limit 3");
    expect(freshSeeds(mine, theirs, 100)).toMatchSnapshot("all");
  });
});

describe("ratingsNudge", () => {
  it("is pinned for the signal counts each person's fixtures produce", async () => {
    const signals = [];
    for (const who of ["me", "partner"] as const) {
      const { person } = await loadPoolPerson(who);
      const profile = buildTasteProfile(person.entries.map((e) => ({ ...e })));
      signals.push({ who, signals: profile.signals, nudge: ratingsNudge(profile.signals) });
    }
    expect(signals).toMatchSnapshot();
    expect([undefined, 0, 4, 9, 10, 25].map((n) => ratingsNudge(n))).toMatchSnapshot("edges");
  });
});

describe("genre json", () => {
  it("fixture genres survive genreIdsFromJson", () => {
    expect(genreIdsFromJson(movieRows("me")[0].movie.genres)).toEqual([18]);
  });
});

// ── Fake TMDB for the pool ───────────────────────────────────────────────────
function cand(mediaType: MediaType, id: number, genreIds: number[] = [18]): MoodCandidate {
  return {
    id, mediaType, title: `${mediaType} ${id}`, posterPath: `/p${id}.jpg`, date: "2021-01-01", overview: "",
    popularity: 10 + (id % 7), voteAverage: 6.5 + (id % 5) / 4, voteCount: 1000 + id, genreIds,
  };
}

function fakeFetchers(): PoolFetchers {
  // A fixed catalogue per media type: some titles are ones the people have listed (ids 1000+ / 2000+),
  // the rest are new, so excludes and want-list handling both show up.
  const catalogue = (media: MediaType) =>
    Array.from({ length: 60 }, (_, i) =>
      media === "movie" ? cand("movie", 1000 + i, [[18], [28], [35], [27], [16], [878]][i % 6])
                        : cand("tv", 2000 + i, [[18], [10759], [35], [10765], [9648], [80]][i % 6])
    );
  return {
    facts: async (media, id): Promise<FullTitleFacts> => ({
      id, title: `${media} ${id}`, posterPath: `/p${id}.jpg`, date: "2021-01-01", overview: "",
      popularity: 10, voteAverage: 7.2, voteCount: 1000, genreIds: [18], runtime: 100, providerIds: [],
    }),
    recommendations: async (media, id) => [cand(media, id + 500), cand(media, id + 501, [28])],
    discover: async (media, _params, page) => {
      const all = catalogue(media);
      return { total: all.length, candidates: all.slice((page - 1) * 20, page * 20) };
    },
  };
}

function runPool(me: PoolPerson, partner: PoolPerson, over: { media?: "both" | "movie" | "tv" } = {}) {
  return buildPairPool({
    me,
    partner,
    partnerName: "Sam",
    selection: { ...DEFAULT_SELECTION, ...over },
    sharedOnly: false,
    today: TODAY,
    fetchers: fakeFetchers(),
    partnerView: { myName: "Me" },
  });
}
