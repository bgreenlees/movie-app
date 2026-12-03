// Pure helpers for the Rate page (/rate). The page is the standard poster grid (PosterCard opens
// the same rate / queue card as everywhere else), so all that's left here is the header counter
// and the "my marks" lookup. Tested in lib/ratePage.test.ts. Spec: docs/specs/rate-or-queue.md §7.

import { toCardEntry, type CardEntry } from "./detailRating";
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

/** My row for a title on the Rate page: the same row the poster strip and card use. */
export type Mark = CardEntry;

/** Turns list responses (movie rows carry movieId, TV rows tvShowId) into marks by title. */
export function marksFrom(
  mediaType: RateMedia,
  entries: Array<{ id?: string; movieId?: number; tvShowId?: number; status: string; rating?: number | null }>,
): Record<string, Mark> {
  const out: Record<string, Mark> = {};
  for (const e of entries) {
    const id = mediaType === "movie" ? e.movieId : e.tvShowId;
    const mark = toCardEntry(mediaType, e);
    if (typeof id === "number" && mark) out[markKey(mediaType, id)] = mark;
  }
  return out;
}

/** The marks after a strip or card saved a row for one title (null: the row was removed). */
export function withMark(marks: Record<string, Mark>, key: string, entry: CardEntry | null): Record<string, Mark> {
  const next = { ...marks };
  if (entry) next[key] = entry;
  else delete next[key];
  return next;
}

/** How many of the titles on screen you've rated (titles from the queue start unrated). */
export function ratedOnScreen(items: RateItem[], marks: Record<string, Mark>): number {
  return items.filter((i) => marks[markKey(i.mediaType, i.id)]?.rating != null).length;
}
