// Pure helpers for the Rate page (/rate). The page is the standard poster grid (PosterCard opens
// the same rate / queue card as everywhere else), so all that's left here is the header counter
// and the "my marks" lookup. Tested in lib/ratePage.test.ts. Spec: docs/specs/rate-or-queue.md §7.

import type { RateItem, RateMedia } from "./rateQueue";

/** The header counter: "Rate 10 for better picks" → "3 rated · 7 more for better picks" → "12 rated". */
export function counterText(sessionRated: number, target: number): { strong: string | null; rest: string } {
  if (sessionRated <= 0) return { strong: null, rest: `Rate ${target} for better picks` };
  if (sessionRated < target) return { strong: `${sessionRated} rated`, rest: ` · ${target - sessionRated} more for better picks` };
  return { strong: `${sessionRated} rated`, rest: "" };
}

export function metaLine(item: RateItem): string {
  return [item.year, item.mediaType === "movie" ? "Movie" : "TV"].filter(Boolean).join(" · ");
}

export const markKey = (mediaType: RateMedia, id: number) => `${mediaType}:${id}`;

export interface Mark {
  status: string;
  rating: number | null;
}

/** Turns list responses (movie rows carry movieId, TV rows tvShowId) into marks by title. */
export function marksFrom(
  mediaType: RateMedia,
  entries: Array<{ movieId?: number; tvShowId?: number; status: string; rating?: number | null }>,
): Record<string, Mark> {
  const out: Record<string, Mark> = {};
  for (const e of entries) {
    const id = mediaType === "movie" ? e.movieId : e.tvShowId;
    if (typeof id === "number") out[markKey(mediaType, id)] = { status: e.status, rating: e.rating ?? null };
  }
  return out;
}

/** How many of the titles on screen you've rated (titles from the queue start unrated). */
export function ratedOnScreen(items: RateItem[], marks: Record<string, Mark>): number {
  return items.filter((i) => marks[markKey(i.mediaType, i.id)]?.rating != null).length;
}
