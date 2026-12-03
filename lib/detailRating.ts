// Pure helpers for rating a title and adding it to the watchlist from its poster card or detail page
// ("Rate it or queue it", docs/specs/rate-or-queue.md §3, §7). Thumb ratings are 1–3, 0 clears.
// The rating and the queue are independent: a rating never touches the queue, and the queue
// never touches the rating. The server applies the rules (lib/entryState.ts); these only build
// the requests and read the answers. No React, no network.

import { entryFlags, type EntryKind } from "./entryState";

export type RateKind = EntryKind;

export interface RateRequest {
  url: string;
  method: "PATCH" | "POST" | "DELETE";
  body?: Record<string, unknown>;
}

/** My row for one title, as the card and the detail page use it. */
export interface CardEntry {
  id: string;
  rating: number | null;
  inQueue: boolean;
  seen: boolean;
  notForMe: boolean;
  /** TV only: partway through. */
  watching: boolean;
  review: string | null;
  currentSeason?: number | null;
  currentEpisode?: number | null;
}

/** Clamp anything odd to 0 (none); valid thumb ratings are 1–3. */
export function normalizeRating(value: number | null | undefined): number {
  return value === 1 || value === 2 || value === 3 ? value : 0;
}

/** Tapping the selected thumb again clears the rating. */
export function nextRating(current: number, tapped: number): number {
  return current === tapped ? 0 : normalizeRating(tapped);
}

function base(kind: RateKind) {
  return kind === "movie" ? "/api/watchlist" : "/api/tv/watchlist";
}

function idField(kind: RateKind, titleId: number) {
  return kind === "movie" ? { movieId: titleId } : { tvShowId: titleId };
}

function patch(kind: RateKind, entryId: string, body: Record<string, unknown>): RateRequest {
  return { url: `${base(kind)}/${encodeURIComponent(entryId)}`, method: "PATCH", body };
}

function post(kind: RateKind, titleId: number, body: Record<string, unknown>): RateRequest {
  return { url: base(kind), method: "POST", body: { ...idField(kind, titleId), ...body } };
}

/**
 * Saves a rating. With a row it updates the rating only, so a queued title stays queued. Without
 * one, a rating adds the title as seen and rated, not queued. Clearing a rating on an unlisted
 * title has nothing to save, so it returns null.
 */
export function buildRateRequest(
  kind: RateKind,
  titleId: number,
  entryId: string | null,
  rating: number
): RateRequest | null {
  const r = normalizeRating(rating);
  if (entryId) return patch(kind, entryId, { rating: r || null });
  if (r === 0) return null;
  return post(kind, titleId, { rating: r });
}

/**
 * Turns the queue on or off. Never touches the rating. Taking an unseen title off the queue
 * leaves nothing on the row, so the server deletes it and answers `{ deleted: true }`.
 */
export function buildQueueRequest(
  kind: RateKind,
  titleId: number,
  entryId: string | null,
  inQueue: boolean
): RateRequest | null {
  if (entryId) return patch(kind, entryId, { inQueue });
  return inQueue ? post(kind, titleId, { inQueue: true }) : null;
}

/** "Not for me" on (hides it from picks and takes it off the queue) or off. */
export function buildNotForMeRequest(
  kind: RateKind,
  titleId: number,
  entryId: string | null,
  notForMe: boolean
): RateRequest | null {
  if (entryId) return patch(kind, entryId, { notForMe });
  return notForMe ? post(kind, titleId, { notForMe: true }) : null;
}

/** Trims a note; an empty note is null (cleared). */
export function cleanNote(note: string | null | undefined): string | null {
  const t = (note ?? "").trim();
  return t ? t : null;
}

/**
 * Saves a note (the `review` field). A note on an unlisted title queues it, so the note has a
 * row to live on. Clearing the note on an unlisted title has nothing to save.
 */
export function buildNoteRequest(
  kind: RateKind,
  titleId: number,
  entryId: string | null,
  note: string | null
): RateRequest | null {
  const n = cleanNote(note);
  if (entryId) return patch(kind, entryId, { review: n });
  return n ? post(kind, titleId, { inQueue: true, review: n }) : null;
}

/**
 * Undoes a queue or "not for me" change.
 * - The title had no row before: delete the row the change created.
 * - The row still exists: put its queue / not-for-me (and TV watching) flags back.
 * - The change deleted the row: create it again with its flags, note and TV progress.
 */
export function buildRevertRequest(
  kind: RateKind,
  titleId: number,
  before: CardEntry | null,
  afterId: string | null
): RateRequest | null {
  if (!before) {
    return afterId ? { url: `${base(kind)}/${encodeURIComponent(afterId)}`, method: "DELETE" } : null;
  }
  const flags = {
    inQueue: before.inQueue,
    notForMe: before.notForMe,
    ...(kind === "tv" && { watching: before.watching }),
  };
  if (afterId) return patch(kind, afterId, flags);
  const rating = normalizeRating(before.rating);
  return post(kind, titleId, {
    ...flags,
    seen: before.seen,
    ...(rating && { rating }),
    ...(before.review && { review: before.review }),
    ...(kind === "tv" && before.currentSeason != null && { currentSeason: before.currentSeason }),
    ...(kind === "tv" && before.currentEpisode != null && { currentEpisode: before.currentEpisode }),
  });
}

/**
 * Whether to offer "Take it off your queue" after a rating: only when a queued title goes from
 * no rating to a rating (you've just watched it), not when a rating is changed or cleared.
 */
export function offerUnqueue(before: CardEntry | null, rating: number): boolean {
  return !!before && before.inQueue && normalizeRating(before.rating) === 0 && normalizeRating(rating) > 0;
}

/** The toast after taking a title off the queue deleted its row. */
export function removedMessage(before: CardEntry | null): string {
  return cleanNote(before?.review) ? "Removed from your watchlist, with your note" : "Removed from your watchlist";
}

const BLANK: CardEntry = {
  id: "",
  rating: null,
  inQueue: false,
  seen: false,
  notForMe: false,
  watching: false,
  review: null,
};

/**
 * What a rating tap shows straight away (the server applies the same rules). A rating marks the
 * title seen and clears "not for me"; it never adds the title to the watchlist or takes it off.
 * Clearing a rating keeps the row as it is otherwise.
 */
export function optimisticRate(entry: CardEntry | null, rating: number): CardEntry | null {
  const r = normalizeRating(rating);
  if (r) return { ...(entry ?? BLANK), rating: r, seen: true, notForMe: false };
  return entry ? { ...entry, rating: null } : null;
}

/**
 * What a watchlist tap shows straight away. On: queued, not "not for me". Off: unqueued (and no
 * longer watching); a row with nothing left (not seen, not hidden) disappears. Never touches the rating.
 */
export function optimisticQueue(entry: CardEntry | null, on: boolean): CardEntry | null {
  if (on) return { ...(entry ?? BLANK), inQueue: true, notForMe: false };
  if (!entry) return null;
  const next = { ...entry, inQueue: false, watching: false };
  return next.seen || next.notForMe ? next : null;
}

/**
 * A list entry from the API as a CardEntry. Uses the flags the API returns, or derives them from
 * `status` + `rating` (lib/entryState.ts) for an answer without them. Null for anything unusable.
 */
export function toCardEntry(kind: RateKind, raw: unknown): CardEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  if (typeof e.id !== "string" || typeof e.status !== "string") return null;
  const rating = typeof e.rating === "number" ? e.rating : null;
  const flags = entryFlags(kind, {
    status: e.status,
    rating,
    inQueue: e.inQueue === true,
    seen: e.seen === true,
    notForMe: e.notForMe === true,
    watching: e.watching === true,
  });
  return {
    id: e.id,
    rating,
    ...flags,
    review: typeof e.review === "string" ? e.review : null,
    ...(kind === "tv" && {
      currentSeason: typeof e.currentSeason === "number" ? e.currentSeason : null,
      currentEpisode: typeof e.currentEpisode === "number" ? e.currentEpisode : null,
    }),
  };
}

/**
 * Reads a list route's answer to a write: the updated row, or null when the row was deleted
 * (`{ deleted: true }`). Throws on anything else.
 */
export function readWriteResult(kind: RateKind, body: unknown): CardEntry | null {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    if (b.deleted === true) return null;
    const entry = toCardEntry(kind, b.entry);
    if (entry) return entry;
  }
  throw new Error("Unexpected response");
}
