import { describe, expect, it, vi } from "vitest";
import {
  PAGE_SIZE,
  SEEDS_PER_PAGE,
  buildRatePage,
  decodeCursor,
  encodeCursor,
  orderByLikelySeen,
  titleKey,
  type RateDeps,
  type RateInputs,
  type RateItem,
  type RawTitle,
} from "./rateQueue";

const movie = (id: number, votes = 1000): RawTitle => ({ id, title: `M${id}`, poster_path: null, release_date: "1999-05-01", vote_count: votes });
const show = (id: number, votes = 1000): RawTitle => ({ id, name: `S${id}`, poster_path: null, first_air_date: "2010-01-01", vote_count: votes });
const own = (id: number): RateItem => ({ mediaType: "movie", id, title: `Own${id}`, posterPath: null, year: 2000, overview: "", reason: "Seen, not rated" });

function deps(over: Partial<RateDeps> = {}): RateDeps {
  return {
    recommendations: vi.fn(async () => []),
    popular: vi.fn(async (media, page) => {
      const base = (page - 1) * 20;
      const results = Array.from({ length: 20 }, (_, i) => (media === "movie" ? movie(base + i + 1, 5000 - i) : show(10_000 + base + i + 1, 4000 - i)));
      return { results, totalPages: 3 };
    }),
    ...over,
  };
}
const inputs = (over: Partial<RateInputs> = {}): RateInputs => ({ own: [], seeds: [], excluded: new Set(), ...over });

describe("buildRatePage", () => {
  it("shows your own seen-not-rated titles first, without any TMDB call", async () => {
    const d = deps();
    const { items, nextCursor } = await buildRatePage(inputs({ own: Array.from({ length: 25 }, (_, i) => own(i + 1)) }), d);
    expect(items).toHaveLength(PAGE_SIZE);
    expect(items.every((i) => i.reason === "Seen, not rated")).toBe(true);
    expect(d.popular).not.toHaveBeenCalled();
    expect(d.recommendations).not.toHaveBeenCalled();
    expect(nextCursor).toMatchObject({ o: 20 });
  });

  it("fills the rest of the page with recommendations, then popular titles", async () => {
    const d = deps({ recommendations: vi.fn(async () => [movie(900, 10), movie(901, 20)]) });
    const { items } = await buildRatePage(
      inputs({ own: [own(1), own(2)], seeds: [{ mediaType: "movie", id: 7, title: "Heat", rating: 3 }] }),
      d,
    );
    expect(items.slice(0, 2).map((i) => i.id)).toEqual([1, 2]);
    expect(items.slice(2, 4).map((i) => i.reason)).toEqual(["Because you loved Heat", "Because you loved Heat"]);
    expect(items.length).toBeLessThanOrEqual(PAGE_SIZE);
  });

  it("caps TMDB calls: at most 5 recommendation seeds and one discover page per type", async () => {
    const seeds = Array.from({ length: 12 }, (_, i) => ({ mediaType: "movie" as const, id: i + 1, title: `T${i}`, rating: 2 }));
    const d = deps();
    const res = await buildRatePage(inputs({ seeds }), d);
    expect(d.recommendations).toHaveBeenCalledTimes(SEEDS_PER_PAGE);
    expect(d.popular).not.toHaveBeenCalled(); // seeds left, recs gave nothing: popular waits for later pages
    expect(res.nextCursor).toMatchObject({ k: 5 });
    const later = await buildRatePage(inputs({ seeds }), d, { o: 0, k: 10, m: 0, t: 0 });
    expect(d.recommendations).toHaveBeenCalledTimes(SEEDS_PER_PAGE + 2);
    expect(d.popular).toHaveBeenCalledTimes(2);
    expect(later.items.length).toBeGreaterThan(0);
  });

  it("never returns anything excluded (on a list, or skipped), or the same title twice", async () => {
    const excluded = new Set([titleKey("movie", 1), titleKey("tv", 10_001)]);
    const d = deps({ recommendations: vi.fn(async () => [movie(1), movie(50), movie(50)]) });
    const { items } = await buildRatePage(inputs({ excluded, seeds: [{ mediaType: "movie", id: 7, title: "X", rating: 2 }] }), d);
    const keys = items.map((i) => titleKey(i.mediaType, i.id));
    expect(keys).not.toContain("movie:1");
    expect(keys).not.toContain("tv:10001");
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("mixes movies and TV by likely-seen rank, with no fixed ratio", async () => {
    const d = deps({
      popular: vi.fn(async (media) => ({
        // movies are many and similar; TV is fewer but every show is more-voted than every movie
        results: media === "movie" ? [movie(1, 100), movie(2, 90), movie(3, 80), movie(4, 70)] : [show(11, 900)],
        totalPages: 1,
      })),
    });
    const { items } = await buildRatePage(inputs(), d);
    expect(items.map((i) => titleKey(i.mediaType, i.id))).toEqual(["movie:1", "tv:11", "movie:2", "movie:3", "movie:4"]);
  });

  it("pages through popular titles without repeating or skipping any", async () => {
    const d = deps();
    const seen: string[] = [];
    let cursor = { o: 0, k: 0, m: 0, t: 0 } as ReturnType<typeof decodeCursor> & object;
    for (let i = 0; i < 3; i++) {
      const res = await buildRatePage(inputs(), d, cursor as never);
      seen.push(...res.items.map((x) => titleKey(x.mediaType, x.id)));
      if (!res.nextCursor) break;
      cursor = res.nextCursor;
    }
    expect(new Set(seen).size).toBe(seen.length);
    // 3 pages of 20 = 60 titles: 30 movies then 30 shows, in rank order, with nothing skipped
    const movies = seen.filter((k) => k.startsWith("movie:")).map((k) => Number(k.slice(6)));
    expect(movies).toEqual(Array.from({ length: movies.length }, (_, i) => i + 1));
  });

  it("ends (null cursor) once own titles, seeds and popular pages are all used up", async () => {
    const d = deps({ popular: vi.fn(async () => ({ results: [], totalPages: 1 })) });
    const res = await buildRatePage(inputs(), d, { o: 0, k: 0, m: 40, t: 40 });
    expect(res.items).toEqual([]);
    expect(res.nextCursor).toBeNull();
  });

  it("skips a page that is entirely excluded instead of reading it forever", async () => {
    const excluded = new Set<string>();
    for (let i = 1; i <= 20; i++) excluded.add(titleKey("movie", i));
    const res = await buildRatePage(inputs({ excluded }), deps());
    expect(res.nextCursor?.m).toBe(20);
  });

  it("survives a failing TMDB call", async () => {
    const d = deps({ recommendations: vi.fn(async () => { throw new Error("TMDB"); }) });
    const res = await buildRatePage(inputs({ seeds: [{ mediaType: "tv", id: 1, title: "X", rating: 3 }] }), d);
    // Seeds are used up, so the page falls through to well-known titles
    expect(res.items.length).toBeGreaterThan(0);
    expect(res.items.every((i) => i.reason === "Popular")).toBe(true);
  });
});

describe("orderByLikelySeen", () => {
  it("ranks within each type, so a small type isn't buried by raw vote counts", () => {
    const item = (mediaType: "movie" | "tv", id: number): RateItem => ({ ...own(id), mediaType });
    const out = orderByLikelySeen([
      { item: item("movie", 1), votes: 9000 },
      { item: item("movie", 2), votes: 8000 },
      { item: item("tv", 3), votes: 50 },
      { item: item("tv", 4), votes: 40 },
    ]);
    expect(out.map((i) => i.id)).toEqual([1, 3, 2, 4]);
  });
});

describe("cursor", () => {
  it("round-trips", () => {
    const c = { o: 3, k: 5, m: 40, t: 20 };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });
  it("treats absent as the start and rejects anything we didn't make", () => {
    expect(decodeCursor(null)).toEqual({ o: 0, k: 0, m: 0, t: 0 });
    for (const bad of ["not base64!", "e30", Buffer.from('{"o":-1,"k":0,"m":0,"t":0}').toString("base64url"), Buffer.from('{"o":"1","k":0,"m":0,"t":0}').toString("base64url"), "a".repeat(300)]) {
      expect(decodeCursor(bad)).toBe("invalid");
    }
  });
});
