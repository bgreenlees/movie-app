/**
 * Client helper: my movie and TV list rows in one map, for pages and cards that show whether a
 * title is queued, rated or hidden. Each row carries the rate/queue flags (docs/specs/rate-or-queue.md).
 */

import { toCardEntry, type CardEntry, type RateKind } from "./detailRating";

/** One of my list rows, movie or TV. `status` is still returned for pages that read it. */
export interface MyEntry extends CardEntry {
  status: string;
  platform?: string | null;
  watchType?: string | null;
}

// Movies: every row is queued, seen or not-for-me, so these three lists cover them all (a row can
// be in two, e.g. rated and queued; it's the same row). TV: the plain list returns every row.
const MOVIE_LISTS = ["queue", "rated", "notForMe"] as const;

function toMyEntry(kind: RateKind, raw: Record<string, unknown>): MyEntry | null {
  const card = toCardEntry(kind, raw);
  if (!card) return null;
  return {
    ...card,
    status: raw.status as string,
    platform: typeof raw.platform === "string" ? raw.platform : null,
    watchType: typeof raw.watchType === "string" ? raw.watchType : null,
  };
}

/**
 * My entries, keyed `movie-123` / `tv-456`. `kinds` limits which are fetched (a movie card
 * doesn't need TV rows). Null when any request fails.
 */
export async function loadMyEntries(kinds: RateKind[] = ["movie", "tv"]): Promise<Record<string, MyEntry> | null> {
  try {
    const urls = [
      ...(kinds.includes("movie") ? MOVIE_LISTS.map((l) => ({ kind: "movie" as const, url: `/api/watchlist?list=${l}` })) : []),
      ...(kinds.includes("tv") ? [{ kind: "tv" as const, url: "/api/tv/watchlist" }] : []),
    ];
    const responses = await Promise.all(urls.map((u) => fetch(u.url)));
    if (!responses.every((r) => r.ok)) return null;
    const bodies = await Promise.all(responses.map((r) => r.json()));
    const entries: Record<string, MyEntry> = {};
    bodies.forEach((body, i) => {
      const kind = urls[i].kind;
      for (const raw of (body?.entries ?? []) as Record<string, unknown>[]) {
        const titleId = kind === "movie" ? raw.movieId : raw.tvShowId;
        const e = toMyEntry(kind, raw);
        if (typeof titleId === "number" && e) entries[`${kind}-${titleId}`] = e;
      }
    });
    return entries;
  } catch {
    return null;
  }
}

/** My row for one title, or null when it isn't on a list. Throws when loading fails. */
export async function loadMyEntry(kind: RateKind, titleId: number): Promise<MyEntry | null> {
  const all = await loadMyEntries([kind]);
  if (!all) throw new Error("Couldn't load your lists");
  return all[`${kind}-${titleId}`] ?? null;
}
