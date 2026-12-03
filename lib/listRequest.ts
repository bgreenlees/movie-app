// Request-side helpers for the list routes (/api/watchlist, /api/tv/watchlist), spec
// docs/specs/rate-or-queue.md §5. Pure: no Prisma, no network. Tested in lib/listRequest.test.ts.
//
// Two ways to ask for a change, both going through lib/entryState.ts:
//  - Old clients send `status` and/or `rating`. These keep today's exact results (applyLegacyChange).
//  - New clients send any of `inQueue`, `seen`, `notForMe`, `watching`. These get the §3 rules
//    (applyChange), including "nothing left" which means the row is deleted.

import {
  applyChange,
  applyLegacyChange,
  changeForStatus,
  entryFlags,
  type EntryChange,
  type EntryKind,
  type EntryState,
  type LegacyStatus,
  type StoredEntry,
} from "./entryState";
import type { Prisma } from "@prisma/client";
import type { Result } from "./validation";

export type ListName = "queue" | "rated" | "notForMe" | "watching";

export interface FlagInput {
  inQueue?: boolean;
  seen?: boolean;
  notForMe?: boolean;
  watching?: boolean;
}

const FLAG_KEYS = ["inQueue", "seen", "notForMe", "watching"] as const;

/**
 * The boolean flags in a request body. Left out = untouched; anything but a real boolean is a 400.
 * `watching` is TV only: movie routes ignore it.
 */
export function parseFlags(kind: EntryKind, body: Record<string, unknown>): Result<FlagInput> {
  const out: FlagInput = {};
  for (const key of FLAG_KEYS) {
    if (kind === "movie" && key === "watching") continue;
    const v = body[key];
    if (v === undefined) continue;
    if (typeof v !== "boolean") return { ok: false, error: `${key} must be true or false` };
    out[key] = v;
  }
  return { ok: true, value: out };
}

export function hasFlags(flags: FlagInput): boolean {
  return Object.keys(flags).length > 0;
}

/**
 * What a create (POST) means. With no `status` and no flags: a rating alone means "seen"
 * (rating = seen, the queue is independent); nothing at all means "add to the queue".
 * A `status` or any flag is taken as sent.
 */
export function createRequest(
  status: LegacyStatus | undefined,
  rating: number | null | undefined,
  flags: FlagInput,
): { status?: LegacyStatus; flags: FlagInput } {
  if (status !== undefined || hasFlags(flags)) return { status, flags };
  if (rating !== null && rating !== undefined) return { flags: { seen: true } };
  return { status: "WANT_TO_WATCH", flags };
}

/** The `?list=` value: null when absent. */
export function parseList(kind: EntryKind, raw: string | null): Result<ListName | null> {
  if (raw === null) return { ok: true, value: null };
  const allowed: ListName[] = kind === "tv" ? ["queue", "rated", "notForMe", "watching"] : ["queue", "rated", "notForMe"];
  return (allowed as string[]).includes(raw)
    ? { ok: true, value: raw as ListName }
    : { ok: false, error: `list must be one of: ${allowed.join(", ")}` };
}

/**
 * Prisma `where` for a list. `status` is always valid and is derived from the flags, so queue /
 * watching / notForMe read it: they're right even for a row the backfill hasn't reached yet.
 * `seen` can't be derived from `status` alone, so "rated" also checks the flag and the rating.
 */
export function movieListWhere(list: ListName): Prisma.WatchlistEntryWhereInput {
  switch (list) {
    case "queue":
      return { status: "WANT_TO_WATCH" };
    case "notForMe":
      return { status: "NOT_INTERESTED" };
    case "rated":
      return { OR: [{ seen: true }, { rating: { not: null } }, { status: "WATCHED" }] };
    case "watching": // movies have no such state; parseList("movie", ...) never returns it
      throw new Error("movies have no 'watching' list");
  }
}

export function tvListWhere(list: ListName): Prisma.TVWatchlistEntryWhereInput {
  switch (list) {
    case "queue":
      return { status: { in: ["WANT_TO_WATCH", "WATCHING"] } };
    case "watching":
      return { status: "WATCHING" };
    case "notForMe":
      return { status: "NOT_INTERESTED" };
    case "rated":
      return { OR: [{ seen: true }, { rating: { not: null } }, { status: "WATCHED" }] };
  }
}

/** "Rated" lists rated titles first (♥, 👍, 👎), then "seen, not rated". */
export const RATED_ORDER = { rating: { sort: "desc", nulls: "last" } } as const;

/**
 * The state a request asks for, or "delete" when it leaves nothing (flag path only).
 * `currentStatus` is the row's status (`"WANT_TO_WATCH"` for a new row). `status` is only set
 * when the client sent one.
 */
export function resolveChange(
  kind: EntryKind,
  current: EntryState,
  currentStatus: LegacyStatus,
  req: { status?: LegacyStatus; rating?: number | null; flags: FlagInput },
): EntryState | "delete" {
  if (!hasFlags(req.flags)) {
    return applyLegacyChange(kind, current, currentStatus, {
      ...(req.status !== undefined && { status: req.status }),
      ...(req.rating !== undefined && { rating: req.rating }),
    });
  }
  const change: EntryChange = {
    ...(req.status !== undefined && changeForStatus(req.status)),
    ...req.flags,
    ...(req.rating !== undefined && { rating: req.rating }),
  };
  return applyChange(kind, current, change);
}

/** An entry as returned to clients: stored fields plus the flags (derived for un-backfilled rows). */
export function withFlags<R extends StoredEntry>(kind: EntryKind, row: R) {
  const f = entryFlags(kind, row);
  return {
    ...row,
    inQueue: f.inQueue,
    seen: f.seen,
    notForMe: f.notForMe,
    ...(kind === "tv" ? { watching: f.watching } : {}),
  };
}
