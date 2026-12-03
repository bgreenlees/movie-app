// Builds one page of the Rate page's queue (spec docs/specs/rate-or-queue.md §5, "Rate page").
// Pure: the database rows and the TMDB calls come in as arguments, so this is tested without
// either. The route (app/api/rate/queue/route.ts) loads the inputs and passes real fetchers.
//
// Sources, in order, filling each page of PAGE_SIZE:
//   1. your own "seen, not rated" titles (you've definitely seen them: the cheapest ratings),
//   2. TMDB recommendations for your most recent ♥ / 👍 titles (up to SEEDS_PER_PAGE per page),
//   3. well-known titles: TMDB discover by vote count, movies and TV.
// Movies and TV are ordered by one "likely seen" score (vote count, ranked within its own type),
// so the mix comes from the data, never from a fixed ratio.
// TMDB calls per page are capped: SEEDS_PER_PAGE recommendation calls + 1 discover page per type.

export const PAGE_SIZE = 20;
export const SEEDS_PER_PAGE = 5;
/** TMDB's discover stops at page 500; each page holds 20 titles per type. */
const TMDB_PAGE_LEN = 20;
const MAX_OFFSET = 100_000;

export type RateMedia = "movie" | "tv";

export interface RateItem {
  mediaType: RateMedia;
  id: number;
  title: string;
  posterPath: string | null;
  year: number | null;
  overview: string;
  /** Set on the person's own seen-not-rated titles: the list row to update instead of creating one. */
  entryId?: string;
  /** Why it's here: "Seen, not rated", "Because you loved Heat", "Popular". */
  reason: string;
}

/** A title as TMDB returns it (movie or TV), reduced to what we read. */
export interface RawTitle {
  id: number;
  title?: string;
  name?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
  overview?: string;
  vote_count?: number;
}

export interface RateSeed {
  mediaType: RateMedia;
  id: number;
  title: string;
  /** 2 = liked, 3 = loved. */
  rating: number;
}

export interface RateDeps {
  recommendations(media: RateMedia, id: number): Promise<RawTitle[]>;
  /** One page of discover sorted by vote count; `totalPages` lets us stop. */
  popular(media: RateMedia, page: number): Promise<{ results: RawTitle[]; totalPages: number }>;
}

export interface RateInputs {
  /** The person's seen-but-unrated titles, in the order to show them. */
  own: RateItem[];
  /** Rated 2 or 3, most recent first. */
  seeds: RateSeed[];
  /** `media:id` of every title on any of their lists, plus skipped titles. */
  excluded: Set<string>;
}

export interface RateCursor {
  /** Own titles already shown. */
  o: number;
  /** Seeds already used. */
  k: number;
  /** Popular movies consumed / popular shows consumed (positions in each type's stream). */
  m: number;
  t: number;
}

export const START_CURSOR: RateCursor = { o: 0, k: 0, m: 0, t: 0 };

export function titleKey(media: RateMedia, id: number): string {
  return `${media}:${id}`;
}

function boundedInt(v: unknown): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_OFFSET ? v : null;
}

export function encodeCursor(c: RateCursor): string {
  return Buffer.from(JSON.stringify(c)).toString("base64url");
}

/** Parses an opaque cursor. null = absent (start); "invalid" for anything we didn't make. */
export function decodeCursor(raw: string | null): RateCursor | "invalid" {
  if (raw === null || raw === "") return START_CURSOR;
  if (raw.length > 200 || !/^[A-Za-z0-9_-]+$/.test(raw)) return "invalid";
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Record<string, unknown>;
    const o = boundedInt(v.o);
    const k = boundedInt(v.k);
    const m = boundedInt(v.m);
    const t = boundedInt(v.t);
    if (o === null || k === null || m === null || t === null) return "invalid";
    return { o, k, m, t };
  } catch {
    return "invalid";
  }
}

function yearOf(date: string | undefined): number | null {
  const y = Number.parseInt((date ?? "").slice(0, 4), 10);
  return Number.isFinite(y) && y > 0 ? y : null;
}

function toItem(media: RateMedia, raw: RawTitle, reason: string): RateItem | null {
  const title = media === "movie" ? raw.title : raw.name;
  if (!title || !Number.isInteger(raw.id)) return null;
  return {
    mediaType: media,
    id: raw.id,
    title,
    posterPath: raw.poster_path ?? null,
    year: yearOf(media === "movie" ? raw.release_date : raw.first_air_date),
    overview: raw.overview ?? "",
    reason,
  };
}

interface Scored {
  item: RateItem;
  /** 0 = most likely seen. Rank within the type, as a fraction of that type's list. */
  score: number;
  votes: number;
}

/** Orders titles by "likely seen": vote count ranked within each type, then merged by that rank. */
export function orderByLikelySeen(entries: Array<{ item: RateItem; votes: number }>): RateItem[] {
  const byType: Record<RateMedia, Array<{ item: RateItem; votes: number }>> = { movie: [], tv: [] };
  for (const e of entries) byType[e.item.mediaType].push(e);
  const scored: Scored[] = [];
  for (const media of ["movie", "tv"] as const) {
    const list = [...byType[media]].sort((a, b) => b.votes - a.votes);
    list.forEach((e, i) => scored.push({ item: e.item, votes: e.votes, score: i / list.length }));
  }
  return scored.sort((a, b) => a.score - b.score || b.votes - a.votes || a.item.id - b.item.id).map((s) => s.item);
}

function reasonFor(seed: RateSeed): string {
  return `Because you ${seed.rating === 3 ? "loved" : "liked"} ${seed.title}`;
}

/** One page of the queue, and the cursor for the next (null when every source is used up). */
export async function buildRatePage(
  inputs: RateInputs,
  deps: RateDeps,
  cursor: RateCursor = START_CURSOR,
): Promise<{ items: RateItem[]; nextCursor: RateCursor | null }> {
  const next: RateCursor = { ...cursor };
  const items: RateItem[] = [];
  const seen = new Set<string>(); // never the same title twice in a page

  const push = (item: RateItem) => {
    const key = titleKey(item.mediaType, item.id);
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  // 1. Your own seen-but-unrated titles
  const ownSlice = inputs.own.slice(cursor.o, cursor.o + PAGE_SIZE);
  ownSlice.forEach(push);
  next.o = cursor.o + ownSlice.length;

  // 2. Recommendations for recent loves and likes
  if (items.length < PAGE_SIZE && cursor.k < inputs.seeds.length) {
    const seeds = inputs.seeds.slice(cursor.k, cursor.k + SEEDS_PER_PAGE);
    next.k = cursor.k + seeds.length;
    const settled = await Promise.allSettled(seeds.map((s) => deps.recommendations(s.mediaType, s.id)));
    const entries: Array<{ item: RateItem; votes: number }> = [];
    const done = new Set<string>();
    settled.forEach((res, i) => {
      if (res.status !== "fulfilled") return;
      for (const raw of res.value) {
        const item = toItem(seeds[i].mediaType, raw, reasonFor(seeds[i]));
        if (!item) continue;
        const key = titleKey(item.mediaType, item.id);
        if (inputs.excluded.has(key) || done.has(key)) continue;
        done.add(key);
        entries.push({ item, votes: raw.vote_count ?? 0 });
      }
    });
    for (const item of orderByLikelySeen(entries)) {
      if (items.length >= PAGE_SIZE) break;
      push(item);
    }
  }

  // 3. Well-known titles, one discover page per type
  let popularDone = false;
  const needsPopular = items.length < PAGE_SIZE && next.o >= inputs.own.length && next.k >= inputs.seeds.length;
  if (needsPopular) {
    const pageOf = (pos: number) => Math.floor(pos / TMDB_PAGE_LEN) + 1;
    const [movies, shows] = await Promise.all(
      (["movie", "tv"] as const).map(async (media) => {
        const pos = media === "movie" ? cursor.m : cursor.t;
        const page = pageOf(pos);
        try {
          const res = await deps.popular(media, page);
          const ended = page > res.totalPages || res.results.length === 0;
          return { media, pos, page, ended, results: res.results.slice(pos - (page - 1) * TMDB_PAGE_LEN) };
        } catch {
          return { media, pos, page, ended: false, results: [] as RawTitle[], failed: true };
        }
      }),
    );
    const streams = [movies, shows];
    const entries: Array<{ item: RateItem; votes: number; pos: number }> = [];
    for (const s of streams) {
      s.results.forEach((raw, i) => {
        const item = toItem(s.media, raw, "Popular");
        if (!item || inputs.excluded.has(titleKey(s.media, item.id))) return;
        entries.push({ item, votes: raw.vote_count ?? 0, pos: s.pos + i });
      });
    }
    // Rank by position in the type's own stream (it is sorted by votes already), merge by that rank
    const ranked = entries
      .map((e) => ({ ...e, score: e.pos }))
      .sort((a, b) => a.score - b.score || (a.item.mediaType === "movie" ? -1 : 1));
    const taken = { movie: 0, tv: 0 }; // next position to read, per type
    for (const e of ranked) {
      if (items.length >= PAGE_SIZE) break;
      push(e.item);
      taken[e.item.mediaType] = Math.max(taken[e.item.mediaType], e.pos + 1);
    }
    // Advance each stream past what we used. A stream we took nothing from, but whose fetched
    // page was all excluded, skips to the end of that page so we don't read it again.
    for (const s of streams) {
      const pageEnd = s.page * TMDB_PAGE_LEN;
      const used = taken[s.media];
      const allExcluded = s.results.length > 0 && !entries.some((e) => e.item.mediaType === s.media);
      const consumed = used > s.pos ? used : allExcluded ? pageEnd : s.pos;
      if (s.media === "movie") next.m = consumed;
      else next.t = consumed;
    }
    popularDone = movies.ended && shows.ended;
  }

  const sourcesLeft = next.o < inputs.own.length || next.k < inputs.seeds.length || !popularDone;
  return { items, nextCursor: sourcesLeft ? next : null };
}
