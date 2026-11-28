/**
 * Client-side helpers for "Tonight for you both" (spec §5.3, §7): draw the 12
 * cards from the ranked pair pool, and build the /picks query string.
 * Pure, so the draw is unit-tested with an injected random.
 */
import type { MoodSelection } from "./moodPicker";
import { FULL_CONFIDENCE_SIGNALS } from "./pairTaste";

export const TONIGHT_COUNT = 12;

/** The minimum a candidate needs from the pool to be drawn. */
export interface Drawable {
  id: number;
  mediaType: "movie" | "tv";
  /** 0–1, 1 = top of the ranked pool */
  pairScore: number;
  /** The one-line why; "Because …" reasons name a seed title (see seedOf) */
  reason?: string;
}

/** Most picks in one draw that may share the same "Because …" seed reason */
export const MAX_PER_SEED = 3;

/**
 * The seed behind a pick: its "Because you both loved X" reason. List-based
 * reasons ("On both your lists") and mood reasons have no seed, so they're
 * never capped.
 */
export function seedOf(c: { reason?: string }): string | null {
  return c.reason?.startsWith("Because ") ? c.reason : null;
}

function seedCounts(items: readonly { reason?: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const c of items) {
    const s = seedOf(c);
    if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  return counts;
}

const keyOf = (c: Drawable) => `${c.mediaType}-${c.id}`;

/**
 * Weight for a candidate when drawing. Squaring the 0–1 rank makes the top of
 * the pool several times likelier than the bottom, so a draw is mostly the
 * best fits with a little variety; the small floor keeps every title possible.
 * Only the rank and score count: never whether it's a movie or a show (§4).
 */
export function drawWeight(pairScore: number): number {
  const s = Number.isFinite(pairScore) ? Math.min(1, Math.max(0, pairScore)) : 0;
  return 0.05 + s * s;
}

export interface DrawOptions {
  count?: number;
  /** Keys (`movie-123`) on screen now; Shuffle avoids repeating them when it can */
  avoid?: ReadonlySet<string>;
  /** Injected for tests; defaults to Math.random */
  random?: () => number;
  /** Cap per seed reason in this draw (default MAX_PER_SEED); relaxed only if the pool can't fill `count` otherwise */
  maxPerSeed?: number;
  /** Titles already on screen that count towards the seed cap (a top-up) */
  keep?: readonly { reason?: string }[];
}

/**
 * Weighted shuffle: draw `count` distinct titles without replacement, each
 * with probability proportional to drawWeight. Titles in `avoid` are only used
 * if there aren't enough others. The result is ordered best first, so the
 * strongest pick leads the row.
 */
export function drawPairPicks<C extends Drawable>(pool: readonly C[], opts: DrawOptions = {}): C[] {
  const {
    count = TONIGHT_COUNT,
    avoid = new Set<string>(),
    random = Math.random,
    maxPerSeed = MAX_PER_SEED,
    keep = [],
  } = opts;

  const seen = new Set<string>();
  const fresh: C[] = [];
  const repeats: C[] = [];
  for (const c of pool) {
    const key = keyOf(c);
    if (seen.has(key)) continue;
    seen.add(key);
    (avoid.has(key) ? repeats : fresh).push(c);
  }

  // One seed (e.g. "Because you both loved The Social Network") can't fill the
  // grid: cap it, drawing fresh titles first, then repeats. Only if that still
  // leaves the grid short is the cap lifted, so rows stay complete.
  const counts = seedCounts(keep);
  const drawn = drawFrom(fresh, count, random, maxPerSeed, counts);
  if (drawn.length < count) drawn.push(...drawFrom(repeats, count - drawn.length, random, maxPerSeed, counts));
  if (drawn.length < count) {
    const taken = new Set(drawn.map(keyOf));
    const rest = [...fresh, ...repeats].filter((c) => !taken.has(keyOf(c)));
    drawn.push(...drawFrom(rest, count - drawn.length, random, Infinity, counts));
  }
  return drawn.sort((a, b) => b.pairScore - a.pairScore);
}

function drawFrom<C extends Drawable>(
  items: readonly C[],
  count: number,
  random: () => number,
  maxPerSeed: number,
  counts: Map<string, number>
): C[] {
  const left = [...items];
  const out: C[] = [];
  while (out.length < count && left.length > 0) {
    // Titles whose seed is already at the cap sit this round out
    const open = (c: C) => {
      const s = seedOf(c);
      return !s || (counts.get(s) ?? 0) < maxPerSeed;
    };
    const eligible = left.filter(open);
    if (eligible.length === 0) break;
    const weights = eligible.map((c) => drawWeight(c.pairScore));
    const total = weights.reduce((x, y) => x + y, 0);
    let r = random() * total;
    let i = 0;
    while (i < eligible.length - 1 && r >= weights[i]) {
      r -= weights[i];
      i++;
    }
    const chosen = eligible[i];
    const s = seedOf(chosen);
    if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
    out.push(chosen);
    left.splice(left.indexOf(chosen), 1);
  }
  return out;
}

/**
 * Shuffle: draw the next `count` titles, avoiding everything shown since the
 * pool loaded (`seen`) while enough unseen titles remain. When fewer than
 * `count` are left, the draw tops up with repeats and the cycle starts again
 * from what's on screen. Returns the new picks and the new `seen` set.
 */
export function nextShuffle<C extends Drawable>(
  pool: readonly C[],
  seen: ReadonlySet<string>,
  opts: { count?: number; random?: () => number } = {}
): { picks: C[]; seen: Set<string> } {
  const count = opts.count ?? TONIGHT_COUNT;
  const unseen = new Set(pool.map(keyOf).filter((k) => !seen.has(k))).size;
  const picks = drawPairPicks(pool, { count, avoid: seen, random: opts.random });
  const shown = picks.map(keyOf);
  return { picks, seen: new Set(unseen >= count ? [...seen, ...shown] : shown) };
}

/**
 * Keep the picks still on screen and top them up to `count` from the pool,
 * so hiding a card (watched, not interested) refills the row instead of
 * leaving a gap. Replacements avoid cards already shown and hidden titles.
 * Returns `current` itself when nothing needs to change, so a state setter
 * can bail out.
 */
export function refillPicks<C extends Drawable>(
  current: readonly C[],
  pool: readonly C[],
  hidden: ReadonlySet<string>,
  opts: { count?: number; random?: () => number } = {}
): C[] {
  const { count = TONIGHT_COUNT, random } = opts;
  const kept = current.filter((c) => !hidden.has(keyOf(c)));
  if (kept.length >= count || kept.length === pool.filter((c) => !hidden.has(keyOf(c))).length) {
    return kept.length === current.length ? (current as C[]) : kept;
  }
  const onScreen = new Set(kept.map(keyOf));
  const candidates = pool.filter((c) => !hidden.has(keyOf(c)) && !onScreen.has(keyOf(c)));
  const extra = drawPairPicks(candidates, { count: count - kept.length, random, keep: kept });
  return [...kept, ...extra].sort((a, b) => b.pairScore - a.pairScore);
}

/**
 * Query for `GET /api/watch-together/[userId]/picks`. Only non-default
 * values are sent; `media` is a filter (both = movies and TV mixed).
 */
export function pairPicksQuery(selection: MoodSelection, sharedOnly: boolean): string {
  const q = new URLSearchParams();
  if (selection.vibe !== "any") q.set("vibe", selection.vibe);
  if (selection.media !== "both") q.set("media", selection.media);
  if (selection.time !== "any") q.set("time", selection.time);
  if (selection.fresh) q.set("fresh", "1");
  if (selection.onMyServices) q.set("services", "1");
  // "Only services we both have" narrows "On our services"; alone it means nothing
  if (selection.onMyServices && sharedOnly) q.set("sharedOnly", "1");
  return q.toString();
}

/** Taste signals a person needs for the model to be fully confident in them. */
export const RATINGS_TARGET = FULL_CONFIDENCE_SIGNALS;

/** The rate-more note: shown until a person has RATINGS_TARGET signals. */
export function ratingsNudge(signals: number | undefined): { count: number; target: number } | null {
  if (typeof signals !== "number" || !Number.isFinite(signals)) return null;
  const count = Math.max(0, Math.floor(signals));
  return count < RATINGS_TARGET ? { count, target: RATINGS_TARGET } : null;
}

/** Which empty state to show when a load returns no titles (§5.3). */
export type EmptyKind = "services" | "mood" | "none";

export function emptyKind(selection: MoodSelection): EmptyKind {
  if (selection.onMyServices) return "services";
  if (selection.vibe !== "any" || selection.time !== "any" || selection.fresh) return "mood";
  return "none";
}
