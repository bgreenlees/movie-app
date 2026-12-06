// One place for the state of a list row ("Rate it or queue it", spec docs/specs/rate-or-queue.md §3–§5).
//
// A row has independent flags (inQueue, seen, notForMe, and for TV watching) plus a rating.
// The old `status` column is kept and is always DERIVED from the flags with legacyStatus(), so the
// recommendation code, which still reads `status` + `rating`, sees exactly what it sees today.
// Every write to a list row must go through entryWriteData() so `status` can't drift from the flags.
//
// Pure: no Prisma, no network. Tested in lib/entryState.test.ts.

export type LegacyStatus = "WANT_TO_WATCH" | "WATCHING" | "WATCHED" | "NOT_INTERESTED";
export type MovieLegacyStatus = Exclude<LegacyStatus, "WATCHING">;
export type EntryKind = "movie" | "tv";

export interface EntryFlags {
  /** You want to watch it (again). */
  inQueue: boolean;
  /** You've seen it. Always true when there's a rating. */
  seen: boolean;
  /** Not interested: hidden from picks. */
  notForMe: boolean;
  /** TV only: partway through. Implies inQueue. Always false for movies. */
  watching: boolean;
}

export interface EntryState extends EntryFlags {
  rating: number | null;
}

/** A row as stored: `status` and `rating` always; the flags once the columns exist. */
export interface StoredEntry {
  status: string;
  rating: number | null;
  inQueue?: boolean | null;
  seen?: boolean | null;
  notForMe?: boolean | null;
  watching?: boolean | null;
}

/** A requested change. Fields left out are untouched. */
export interface EntryChange {
  rating?: number | null;
  seen?: boolean;
  notForMe?: boolean;
  inQueue?: boolean;
  watching?: boolean;
}

const NO_FLAGS: EntryFlags = { inQueue: false, seen: false, notForMe: false, watching: false };

/**
 * The flags today's `status` + `rating` mean. Same rules as the backfill SQL
 * (scripts/backfill-entry-flags.sql); the two must stay in step.
 */
export function flagsFromStatus(kind: EntryKind, status: string, rating: number | null): EntryFlags {
  const watching = kind === "tv" && status === "WATCHING";
  return {
    inQueue: status === "WANT_TO_WATCH" || watching,
    seen: status === "WATCHED" || rating !== null,
    notForMe: status === "NOT_INTERESTED",
    watching,
  };
}

/** The `status` to store alongside the flags. */
export function legacyStatus(kind: "movie", flags: EntryFlags): MovieLegacyStatus;
export function legacyStatus(kind: EntryKind, flags: EntryFlags): LegacyStatus;
export function legacyStatus(kind: EntryKind, flags: EntryFlags): LegacyStatus {
  if (flags.notForMe) return "NOT_INTERESTED";
  if (kind === "tv" && flags.watching) return "WATCHING";
  if (flags.inQueue) return "WANT_TO_WATCH";
  return "WATCHED";
}

/**
 * The row's flags. Derived from `status` + `rating` when the row hasn't been backfilled yet
 * (all flags false), when the flags disagree with `status`, or when they break a rule (a rating
 * without `seen`, or `watching` without `inQueue`). The last two only happen if code from before
 * this change edited the row after the backfill. In every case `status` + `rating` are the truth.
 * Same conditions as the backfill SQL's WHERE clauses.
 */
export function entryFlags(kind: EntryKind, row: StoredEntry): EntryFlags {
  const stored: EntryFlags = {
    inQueue: row.inQueue === true,
    seen: row.seen === true,
    notForMe: row.notForMe === true,
    watching: kind === "tv" && row.watching === true,
  };
  const allFalse = !stored.inQueue && !stored.seen && !stored.notForMe && !stored.watching;
  const broken = (row.rating !== null && !stored.seen) || (stored.watching && !stored.inQueue);
  if (allFalse || broken || legacyStatus(kind, stored) !== row.status) {
    return flagsFromStatus(kind, row.status, row.rating);
  }
  return stored;
}

/** The row's full state (flags + rating). */
export function entryState(kind: EntryKind, row: StoredEntry): EntryState {
  return { ...entryFlags(kind, row), rating: row.rating };
}

/** A row that isn't on any list yet. */
export function emptyState(): EntryState {
  return { ...NO_FLAGS, rating: null };
}

/**
 * Applies a change and the §3 rules. Fields are applied in this order, so when one request asks
 * for two things that clash, the later one wins: rating, seen, notForMe, inQueue, watching.
 *
 * - A rating (non-null) sets seen and clears notForMe. Clearing a rating keeps seen.
 * - seen = false clears the rating (you can't rate what you haven't seen).
 * - notForMe on clears inQueue and watching.
 * - inQueue on clears notForMe; inQueue off clears watching.
 * - watching on sets inQueue and clears notForMe.
 *
 * Returns "delete" when nothing is left (not queued, not seen, not "not for me").
 */
export function applyChange(kind: EntryKind, state: EntryState, change: EntryChange): EntryState | "delete" {
  const s = applyRules(kind, state, change);
  return isEmpty(s) ? "delete" : s;
}

function isEmpty(s: EntryFlags): boolean {
  return !s.inQueue && !s.seen && !s.notForMe;
}

function applyRules(kind: EntryKind, state: EntryState, change: EntryChange): EntryState {
  const s: EntryState = { ...state };
  if (change.rating !== undefined) {
    s.rating = change.rating;
    if (change.rating !== null) {
      s.seen = true;
      s.notForMe = false;
    }
  }
  if (change.seen !== undefined) {
    s.seen = change.seen;
    if (!change.seen) s.rating = null;
  }
  if (change.notForMe !== undefined) {
    s.notForMe = change.notForMe;
    if (change.notForMe) {
      s.inQueue = false;
      s.watching = false;
    }
  }
  if (change.inQueue !== undefined) {
    s.inQueue = change.inQueue;
    if (change.inQueue) s.notForMe = false;
    else s.watching = false;
  }
  if (change.watching !== undefined) {
    s.watching = change.watching;
    if (change.watching) {
      s.inQueue = true;
      s.notForMe = false;
    }
  }
  if (kind === "movie") s.watching = false;
  if (s.rating !== null) s.seen = true;
  return s;
}

/**
 * The flag change that today's `status` value asks for. Applying it always gives a state whose
 * legacyStatus() is that status, and changes nothing on a row that already has that status.
 */
export function changeForStatus(status: LegacyStatus): EntryChange {
  switch (status) {
    case "WANT_TO_WATCH":
      return { inQueue: true, watching: false };
    case "WATCHING":
      return { watching: true };
    case "WATCHED":
      return { seen: true, notForMe: false, inQueue: false };
    case "NOT_INTERESTED":
      return { notForMe: true };
  }
}

/**
 * Today's requests (`status` and/or `rating`) applied to a row, with today's results: the stored
 * status is the one requested, or the row's current one when none is sent, and the rating is
 * the one sent. The status is re-applied after the rating, so rating a "not interested" or
 * "watching" row keeps that status, exactly as before the flags existed.
 */
export function applyLegacyChange(
  kind: EntryKind,
  current: EntryState,
  currentStatus: LegacyStatus,
  req: { status?: LegacyStatus; rating?: number | null },
): EntryState {
  const rated = req.rating === undefined ? current : applyRules(kind, current, { rating: req.rating });
  const out = applyRules(kind, rated, changeForStatus(req.status ?? currentStatus));
  // Every status leaves at least one flag set, so this can't happen; fail loudly if it ever does.
  if (isEmpty(out)) throw new Error("applyLegacyChange: a status change left an empty row");
  return out;
}

/** The fields to write to a movie row. Every write to watchlist_entries goes through this. */
export function movieWriteData(state: EntryState) {
  return {
    inQueue: state.inQueue,
    seen: state.seen,
    notForMe: state.notForMe,
    rating: state.rating,
    status: legacyStatus("movie", state),
  };
}

/** The fields to write to a TV row. Every write to tv_watchlist_entries goes through this. */
export function tvWriteData(state: EntryState) {
  return {
    inQueue: state.inQueue,
    seen: state.seen,
    notForMe: state.notForMe,
    watching: state.watching,
    rating: state.rating,
    status: legacyStatus("tv", state),
  };
}

/** Spec name for the write helper: movie or TV fields for Prisma, with `status` derived. */
export function entryWriteData(kind: "movie", state: EntryState): ReturnType<typeof movieWriteData>;
export function entryWriteData(kind: "tv", state: EntryState): ReturnType<typeof tvWriteData>;
export function entryWriteData(
  kind: EntryKind,
  state: EntryState,
): ReturnType<typeof movieWriteData> | ReturnType<typeof tvWriteData>;
export function entryWriteData(kind: EntryKind, state: EntryState) {
  return kind === "movie" ? movieWriteData(state) : tvWriteData(state);
}

/**
 * `where` fields that match the row only while it's still as it was read. A write computed from a
 * row's state adds these, so two quick requests (e.g. rate, then "watched") can't overwrite each
 * other with stale flags: the second one finds no match, re-reads and tries again.
 */
export function unchangedSince<R extends StoredEntry>(kind: EntryKind, row: R) {
  return {
    status: row.status as R["status"],
    rating: row.rating,
    inQueue: row.inQueue === true,
    seen: row.seen === true,
    notForMe: row.notForMe === true,
    ...(kind === "tv" ? { watching: row.watching === true } : {}),
  };
}

/** Prisma's unique-constraint error: another request created the same row first. */
export function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";
}

/** Prisma's "record to update not found" (the row changed or was deleted since it was read). */
export function isStaleWrite(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2025";
}

/** How many times a PATCH re-reads and retries when the row changed under it. */
export const STALE_WRITE_ATTEMPTS = 3;
