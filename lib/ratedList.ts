// Pure helpers for the Rated tab on My Movies / My TV (docs/design/218-rate-or-queue/spec.md §2).
// Kept out of the pages so grouping and filtering can be unit-tested without React.

export type RatedFilter = "all" | "love" | "like" | "dislike" | "unrated";

export interface RatedItem {
  rating?: number | null;
}

/** ♥ / 👍 / 👎 for a 1–3 rating; null for no rating or an old out-of-range value. */
export function ratingIcon(rating: number | null | undefined): string | null {
  return rating === 3 ? "♥" : rating === 2 ? "👍" : rating === 1 ? "👎" : null;
}

/** Spoken label for the rating badge. */
export function ratingLabel(rating: number | null | undefined): string | null {
  return rating === 3 ? "Love" : rating === 2 ? "Like" : rating === 1 ? "Didn't like" : null;
}

/**
 * Top-left chip on the Watchlist tab: "Rewatch" for a title on your watchlist you've rated;
 * otherwise none. PosterCard draws the rating's icon after it (pass the rating as `chipRating`).
 */
export function rewatchChip(rating: number | null | undefined): string | null {
  return ratingIcon(rating) ? "Rewatch" : null;
}

function group(rating: number | null | undefined): Exclude<RatedFilter, "all"> {
  return rating === 3 ? "love" : rating === 2 ? "like" : rating === 1 ? "dislike" : "unrated";
}

export interface RatedGroups<T> {
  love: T[];
  like: T[];
  dislike: T[];
  /** "Seen, not rated": seen, but no usable 1–3 rating. */
  unrated: T[];
}

/** Splits entries by rating. Order within a group is kept as given (the API sends newest first). */
export function groupRated<T extends RatedItem>(entries: T[]): RatedGroups<T> {
  const out: RatedGroups<T> = { love: [], like: [], dislike: [], unrated: [] };
  for (const e of entries) out[group(e.rating)].push(e);
  return out;
}

export interface RatedPill {
  filter: RatedFilter;
  label: string;
  count: number;
}

/** The 1–3 rating a filter pill stands for (RatedTab draws its icon), or null. */
export function filterRating(filter: RatedFilter): number | null {
  return filter === "love" ? 3 : filter === "like" ? 2 : filter === "dislike" ? 1 : null;
}

/** Filter pills with counts. A pill with no titles is dropped, except "All". */
export function ratedPills<T extends RatedItem>(entries: T[]): RatedPill[] {
  const g = groupRated(entries);
  const pills: RatedPill[] = [
    { filter: "all", label: "All", count: entries.length },
    { filter: "love", label: "Loved", count: g.love.length },
    { filter: "like", label: "Liked", count: g.like.length },
    { filter: "dislike", label: "Didn't like", count: g.dislike.length },
    { filter: "unrated", label: "Not rated", count: g.unrated.length },
  ];
  return pills.filter((p) => p.filter === "all" || p.count > 0);
}

/**
 * What the Rated tab shows for a filter: the rated titles (♥, 👍, 👎 order) and the
 * "Seen, not rated" ones, which come after them. "Not rated" shows only the second part.
 */
export function ratedView<T extends RatedItem>(
  entries: T[],
  filter: RatedFilter
): { rated: T[]; unrated: T[] } {
  const g = groupRated(entries);
  switch (filter) {
    case "love":
      return { rated: g.love, unrated: [] };
    case "like":
      return { rated: g.like, unrated: [] };
    case "dislike":
      return { rated: g.dislike, unrated: [] };
    case "unrated":
      return { rated: [], unrated: g.unrated };
    default:
      return { rated: [...g.love, ...g.like, ...g.dislike], unrated: g.unrated };
  }
}
