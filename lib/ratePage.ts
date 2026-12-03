// Pure helpers for the Rate page (/rate): the API calls each action makes, the counter text and
// the keyboard shortcuts. The page just wires them to state. Tested in lib/ratePage.test.ts.
// Spec: docs/specs/rate-or-queue.md §7; design: docs/design/218-rate-or-queue/spec.md §5.

import type { RateItem, RateMedia } from "./rateQueue";

export interface ApiCall {
  url: string;
  method: "POST" | "PATCH" | "DELETE";
  body: Record<string, unknown>;
}

const listBase = (m: RateMedia) => (m === "movie" ? "/api/watchlist" : "/api/tv/watchlist");
const idField = (m: RateMedia) => (m === "movie" ? "movieId" : "tvShowId");

/** Rating a title: updates the row we already have ("seen, not rated"), else adds it as rated. */
export function rateCall(item: RateItem, rating: 1 | 2 | 3): ApiCall {
  if (item.entryId) return { url: `${listBase(item.mediaType)}/${encodeURIComponent(item.entryId)}`, method: "PATCH", body: { rating } };
  return { url: listBase(item.mediaType), method: "POST", body: { [idField(item.mediaType)]: item.id, rating } };
}

/** "+ Queue": queue it without rating (haven't seen, but want to). */
export function queueCall(item: RateItem): ApiCall {
  if (item.entryId) return { url: `${listBase(item.mediaType)}/${encodeURIComponent(item.entryId)}`, method: "PATCH", body: { inQueue: true } };
  return { url: listBase(item.mediaType), method: "POST", body: { [idField(item.mediaType)]: item.id, inQueue: true } };
}

export const skipCall = (item: RateItem): ApiCall => ({
  url: "/api/rate/skip",
  method: "POST",
  body: { mediaType: item.mediaType, tmdbId: item.id },
});

export type DoneKind = "rated" | "queued" | "skipped";

export interface DoneAction {
  item: RateItem;
  kind: DoneKind;
  rating?: 1 | 2 | 3;
  /** The row's id, from the create response (or the title's own row). */
  entryId: string | null;
}

/**
 * Undoing the last action. A new row is removed by taking away its only reason to exist (PATCH
 * to a state with nothing left deletes it, spec §3); a row that existed before just loses the
 * change. A skip is lifted.
 */
export function undoCall(done: DoneAction): ApiCall | null {
  const { item, kind, entryId } = done;
  if (kind === "skipped") return { url: "/api/rate/skip", method: "DELETE", body: { mediaType: item.mediaType, tmdbId: item.id } };
  const id = entryId ?? item.entryId;
  if (!id) return null;
  const url = `${listBase(item.mediaType)}/${encodeURIComponent(id)}`;
  if (kind === "rated") return { url, method: "PATCH", body: item.entryId ? { rating: null } : { seen: false, rating: null } };
  return { url, method: "PATCH", body: { inQueue: false } };
}

export const RATE_LABEL: Record<1 | 2 | 3, { emoji: string; label: string }> = {
  1: { emoji: "👎", label: "Didn't like" },
  2: { emoji: "👍", label: "Liked" },
  3: { emoji: "♥", label: "Loved" },
};

/** The header counter: "Rate 10 for better picks" → "3 rated · 7 more for better picks" → "12 rated". */
export function counterText(sessionRated: number, target: number): { strong: string | null; rest: string } {
  if (sessionRated <= 0) return { strong: null, rest: `Rate ${target} for better picks` };
  if (sessionRated < target) return { strong: `${sessionRated} rated`, rest: ` · ${target - sessionRated} more for better picks` };
  return { strong: `${sessionRated} rated`, rest: "" };
}

export type RateKey = { action: "rate"; rating: 1 | 2 | 3 } | { action: "skip" } | { action: "queue" } | { action: "undo" };

/** Keyboard shortcuts (desktop): 1 / 2 / 3 rate, Space haven't seen, Q queue, U undo. */
export function keyAction(key: string): RateKey | null {
  switch (key) {
    case "1":
      return { action: "rate", rating: 1 };
    case "2":
      return { action: "rate", rating: 2 };
    case "3":
      return { action: "rate", rating: 3 };
    case " ":
      return { action: "skip" };
    case "q":
    case "Q":
      return { action: "queue" };
    case "u":
    case "U":
      return { action: "undo" };
    default:
      return null;
  }
}

/** Shortcuts must not fire while someone is typing (e.g. in the search box). */
export function isTypingTarget(el: { tagName?: string; isContentEditable?: boolean } | null): boolean {
  if (!el) return false;
  const tag = (el.tagName ?? "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

export function metaLine(item: RateItem): string {
  return [item.year, item.mediaType === "movie" ? "Movie" : "TV"].filter(Boolean).join(" · ");
}
