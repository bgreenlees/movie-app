import { describe, expect, it } from "vitest";
import {
  applyChange,
  applyLegacyChange,
  changeForStatus,
  emptyState,
  entryFlags,
  entryState,
  entryWriteData,
  flagsFromStatus,
  legacyStatus,
  type EntryKind,
  type EntryState,
  type LegacyStatus,
} from "./entryState";
import { MOVIE_STATUSES, RATINGS, TV_STATUSES, movieRows, tvRows } from "./__fixtures__/listEntries";
import { buildTasteProfile, type TasteStatus } from "./pairTaste";

const KINDS: [EntryKind, readonly LegacyStatus[]][] = [
  ["movie", MOVIE_STATUSES],
  ["tv", TV_STATUSES],
];

/** What the backfill SQL (scripts/backfill-entry-flags.sql) stores for a row. */
function backfill(kind: EntryKind, row: { status: string; rating: number | null }) {
  return { ...row, ...flagsFromStatus(kind, row.status, row.rating) };
}

type StoredRow = { status: string; rating: number | null; inQueue: boolean; seen: boolean; notForMe: boolean; watching: boolean };

/** The backfill SQL's WHERE clause: does it rewrite this already-flagged row? */
function sqlRewrites(kind: EntryKind, r: StoredRow): boolean {
  const noFlags = !r.inQueue && !r.seen && !r.notForMe && (kind === "movie" || !r.watching);
  const ratedUnseen = r.rating !== null && !r.seen;
  const watchingUnqueued = kind === "tv" && r.watching && !r.inQueue;
  return noFlags || ratedUnseen || watchingUnqueued || legacyStatus(kind, r) !== r.status;
}

/** The backfill SQL run over a row that may already have flags. */
function rerunBackfill(kind: EntryKind, r: StoredRow): StoredRow {
  return sqlRewrites(kind, r) ? { ...r, ...flagsFromStatus(kind, r.status, r.rating) } : r;
}

/** The SQL's post-backfill checks: true when the row would make them fail. */
function sqlCheckRejects(kind: EntryKind, r: StoredRow): boolean {
  const drift = legacyStatus(kind, r) !== r.status;
  const invalid =
    (!r.inQueue && !r.seen && !r.notForMe) ||
    (r.rating !== null && !r.seen) ||
    (kind === "tv" && r.watching && !r.inQueue);
  return drift || invalid;
}

function isValid(kind: EntryKind, s: EntryState): boolean {
  if (s.rating !== null && !s.seen) return false;
  if (s.watching && !s.inQueue) return false;
  if (s.notForMe && (s.inQueue || s.watching)) return false;
  if (kind === "movie" && s.watching) return false;
  return s.inQueue || s.seen || s.notForMe;
}

function state(over: Partial<EntryState> = {}): EntryState {
  return { ...emptyState(), ...over };
}

describe("backfill → entryFlags → legacyStatus round-trips every status × rating", () => {
  for (const [kind, statuses] of KINDS) {
    for (const status of statuses) {
      for (const rating of RATINGS) {
        it(`${kind} ${status} / ${rating}`, () => {
          const row = backfill(kind, { status, rating });
          const flags = entryFlags(kind, row);
          expect(legacyStatus(kind, flags)).toBe(status);
          // The backfilled row keeps exactly the flags the SQL wrote
          expect(flags).toEqual(flagsFromStatus(kind, status, rating));
          // Not backfilled yet (all flags false): derived from status, same answer
          expect(legacyStatus(kind, entryFlags(kind, { status, rating }))).toBe(status);
          // And a write of that state stores the same status and rating
          const data = entryWriteData(kind, entryState(kind, row));
          expect(data.status).toBe(status);
          expect(data.rating).toBe(rating);
        });
      }
    }
  }

  it("matches the spec's table", () => {
    expect(flagsFromStatus("movie", "WANT_TO_WATCH", null)).toEqual({ inQueue: true, seen: false, notForMe: false, watching: false });
    expect(flagsFromStatus("movie", "WANT_TO_WATCH", 3)).toEqual({ inQueue: true, seen: true, notForMe: false, watching: false });
    expect(flagsFromStatus("tv", "WATCHING", null)).toEqual({ inQueue: true, seen: false, notForMe: false, watching: true });
    expect(flagsFromStatus("movie", "WATCHED", null)).toEqual({ inQueue: false, seen: true, notForMe: false, watching: false });
    expect(flagsFromStatus("movie", "NOT_INTERESTED", 2)).toEqual({ inQueue: false, seen: true, notForMe: true, watching: false });
    expect(flagsFromStatus("movie", "NOT_INTERESTED", null)).toEqual({ inQueue: false, seen: false, notForMe: true, watching: false });
  });
});

describe("re-running the backfill on rows old code edited after the first run", () => {
  it("repairs a queued row that old code rated without setting seen", () => {
    // WANT_TO_WATCH backfilled with no rating, then old code added rating 3: flags still say unseen
    const row: StoredRow = { status: "WANT_TO_WATCH", rating: 3, inQueue: true, seen: false, notForMe: false, watching: false };
    expect(sqlCheckRejects("movie", row)).toBe(true);
    const fixed = rerunBackfill("movie", row);
    expect(fixed).toEqual({ ...row, seen: true });
    expect(sqlCheckRejects("movie", fixed)).toBe(false);
    // The app reads it the same way even before the SQL runs
    expect(entryFlags("movie", row)).toEqual({ inQueue: true, seen: true, notForMe: false, watching: false });
    expect(entryWriteData("movie", entryState("movie", row))).toMatchObject({ status: "WANT_TO_WATCH", rating: 3, seen: true });
  });

  it("repairs a TV row with watching but not queued", () => {
    const row: StoredRow = { status: "WATCHING", rating: null, inQueue: false, seen: false, notForMe: false, watching: true };
    expect(sqlCheckRejects("tv", row)).toBe(true);
    expect(sqlCheckRejects("tv", rerunBackfill("tv", row))).toBe(false);
    expect(entryFlags("tv", row)).toEqual(flagsFromStatus("tv", "WATCHING", null));
  });

  it("every flag combination the checks reject is one the backfill repairs", () => {
    const bools = [false, true];
    for (const [kind, statuses] of KINDS) {
      for (const status of statuses) {
        for (const rating of RATINGS) {
          for (const inQueue of bools) for (const seen of bools) for (const notForMe of bools) {
            for (const watching of kind === "tv" ? bools : [false]) {
              const row: StoredRow = { status, rating, inQueue, seen, notForMe, watching };
              const after = rerunBackfill(kind, row);
              expect(sqlCheckRejects(kind, after), `${kind} ${JSON.stringify(row)}`).toBe(false);
              expect(after.status).toBe(status);
              expect(after.rating).toBe(rating);
            }
          }
        }
      }
    }
  });
});

describe("golden fixtures through the backfill", () => {
  // The recommendation readers read `status` and `rating`. If both come out identical for every
  // fixture row, every snapshot in recoParity.test.ts is unchanged by construction.
  it("give back the same rows for both people, movies and TV", () => {
    for (const who of ["me", "partner"] as const) {
      for (const row of movieRows(who)) {
        const data = entryWriteData("movie", entryState("movie", backfill("movie", row)));
        expect({ ...row, status: data.status, rating: data.rating }).toEqual(row);
      }
      for (const row of tvRows(who)) {
        const data = entryWriteData("tv", entryState("tv", backfill("tv", row)));
        expect({ ...row, status: data.status, rating: data.rating }).toEqual(row);
      }
    }
  });

  it("give the same taste profile", () => {
    const entries = (who: "me" | "partner", via: boolean) => [
      ...movieRows(who).map((r) => {
        const s = via ? entryWriteData("movie", entryState("movie", backfill("movie", r))) : r;
        return { mediaType: "movie" as const, status: s.status as TasteStatus, rating: s.rating, genreIds: r.movie.genres.map((g) => g.id) };
      }),
      ...tvRows(who).map((r) => {
        const s = via ? entryWriteData("tv", entryState("tv", backfill("tv", r))) : r;
        return { mediaType: "tv" as const, status: s.status as TasteStatus, rating: s.rating, genreIds: r.tvShow.genres.map((g) => g.id) };
      }),
    ];
    for (const who of ["me", "partner"] as const) {
      expect(buildTasteProfile(entries(who, true))).toEqual(buildTasteProfile(entries(who, false)));
    }
  });
});

describe("entryFlags", () => {
  it("uses the stored flags when they agree with status", () => {
    // Rated and queued, seen: stored as WANT_TO_WATCH
    expect(entryFlags("movie", { status: "WANT_TO_WATCH", rating: null, inQueue: true, seen: true, notForMe: false })).toEqual({
      inQueue: true,
      seen: true,
      notForMe: false,
      watching: false,
    });
  });

  it("derives from status when the flags disagree (old code edited the row after the backfill)", () => {
    expect(entryFlags("movie", { status: "WATCHED", rating: 2, inQueue: true, seen: true, notForMe: false })).toEqual(
      flagsFromStatus("movie", "WATCHED", 2),
    );
  });

  it("ignores `watching` on movies", () => {
    expect(entryFlags("movie", { status: "WANT_TO_WATCH", rating: null, inQueue: true, watching: true }).watching).toBe(false);
  });
});

describe("legacyStatus", () => {
  it("not for me wins, then watching, then queue, else watched", () => {
    expect(legacyStatus("tv", { inQueue: true, seen: true, notForMe: true, watching: true })).toBe("NOT_INTERESTED");
    expect(legacyStatus("tv", { inQueue: true, seen: false, notForMe: false, watching: true })).toBe("WATCHING");
    expect(legacyStatus("movie", { inQueue: true, seen: false, notForMe: false, watching: true })).toBe("WANT_TO_WATCH");
    expect(legacyStatus("movie", { inQueue: true, seen: true, notForMe: false, watching: false })).toBe("WANT_TO_WATCH");
    expect(legacyStatus("movie", { inQueue: false, seen: true, notForMe: false, watching: false })).toBe("WATCHED");
  });
});

describe("applyChange (spec §3 rules)", () => {
  it("a rating sets seen and clears notForMe", () => {
    expect(applyChange("movie", state({ notForMe: true }), { rating: 3 })).toEqual(state({ rating: 3, seen: true }));
  });

  it("rating a queued title keeps it queued", () => {
    expect(applyChange("movie", state({ inQueue: true }), { rating: 2 })).toEqual(state({ inQueue: true, seen: true, rating: 2 }));
  });

  it("clearing a rating keeps seen", () => {
    expect(applyChange("movie", state({ seen: true, rating: 1 }), { rating: null })).toEqual(state({ seen: true }));
  });

  it("seen off clears the rating", () => {
    expect(applyChange("movie", state({ inQueue: true, seen: true, rating: 2 }), { seen: false })).toEqual(state({ inQueue: true }));
  });

  it("queue on clears notForMe; queue off clears watching", () => {
    expect(applyChange("movie", state({ notForMe: true }), { inQueue: true })).toEqual(state({ inQueue: true }));
    expect(applyChange("tv", state({ inQueue: true, watching: true, seen: true }), { inQueue: false })).toEqual(state({ seen: true }));
  });

  it("notForMe on clears queue and watching but keeps a rating", () => {
    expect(applyChange("tv", state({ inQueue: true, watching: true, seen: true, rating: 2 }), { notForMe: true })).toEqual(
      state({ notForMe: true, seen: true, rating: 2 }),
    );
  });

  it("watching implies queued (TV) and never sticks on a movie", () => {
    expect(applyChange("tv", state({ notForMe: true }), { watching: true })).toEqual(state({ inQueue: true, watching: true }));
    expect(applyChange("movie", state(), { watching: true })).toEqual(state({ inQueue: true }));
  });

  it("returns delete when nothing is left", () => {
    expect(applyChange("movie", state({ inQueue: true }), { inQueue: false })).toBe("delete");
    expect(applyChange("tv", state({ notForMe: true }), { notForMe: false })).toBe("delete");
    expect(applyChange("movie", state({ seen: true }), { seen: false })).toBe("delete");
  });

  it("never leaves an invalid state, from any state, for any single change", () => {
    const bools = [false, true];
    const changes = [
      { rating: 1 }, { rating: null }, { seen: true }, { seen: false }, { notForMe: true }, { notForMe: false },
      { inQueue: true }, { inQueue: false }, { watching: true }, { watching: false },
    ];
    for (const kind of ["movie", "tv"] as const) {
      for (const inQueue of bools) for (const seen of bools) for (const notForMe of bools) for (const watching of bools) {
        for (const rating of [null, 2]) {
          const start = { inQueue, seen, notForMe, watching, rating };
          if (!isValid(kind, start)) continue;
          for (const change of changes) {
            const out = applyChange(kind, { inQueue, seen, notForMe, watching, rating }, change);
            if (out !== "delete") expect(isValid(kind, out), JSON.stringify({ start, change, out })).toBe(true);
          }
        }
      }
    }
  });
});

describe("changeForStatus", () => {
  it("changes nothing on a row that already has that status", () => {
    for (const [kind, statuses] of KINDS) {
      for (const status of statuses) {
        for (const rating of RATINGS) {
          const s = entryState(kind, { status, rating });
          expect(applyChange(kind, s, changeForStatus(status))).toEqual(s);
        }
      }
    }
  });
});

describe("applyLegacyChange gives today's results for today's requests", () => {
  // Today: PATCH { status?, rating? } stores the status sent (or keeps the current one) and the
  // rating sent (or keeps the current one). Every from-status × to-status × rating combination.
  for (const [kind, statuses] of KINDS) {
    for (const from of statuses) {
      for (const fromRating of RATINGS) {
        it(`${kind} from ${from} / ${fromRating}`, () => {
          const current = entryState(kind, { status: from, rating: fromRating });
          for (const to of [undefined, ...statuses]) {
            for (const rating of [undefined, null, 1, 2, 3]) {
              const out = applyLegacyChange(kind, current, from, { status: to, rating });
              const data = entryWriteData(kind, out);
              expect(data.status).toBe(to ?? from);
              expect(data.rating).toBe(rating === undefined ? fromRating : rating);
            }
          }
        });
      }
    }
  }

  it("rating a not-interested title keeps it not interested", () => {
    const out = applyLegacyChange("movie", entryState("movie", { status: "NOT_INTERESTED", rating: null }), "NOT_INTERESTED", { rating: 3 });
    expect(entryWriteData("movie", out)).toEqual({ inQueue: false, seen: true, notForMe: true, rating: 3, status: "NOT_INTERESTED" });
  });

  it("rating a title on the want list keeps it queued and marks it seen", () => {
    const out = applyLegacyChange("movie", entryState("movie", { status: "WANT_TO_WATCH", rating: null }), "WANT_TO_WATCH", { rating: 2 });
    expect(entryWriteData("movie", out)).toEqual({ inQueue: true, seen: true, notForMe: false, rating: 2, status: "WANT_TO_WATCH" });
  });

  it("a new row from POST", () => {
    expect(entryWriteData("movie", applyLegacyChange("movie", emptyState(), "WANT_TO_WATCH", {}))).toEqual({
      inQueue: true, seen: false, notForMe: false, rating: null, status: "WANT_TO_WATCH",
    });
    expect(entryWriteData("tv", applyLegacyChange("tv", emptyState(), "WANT_TO_WATCH", { status: "WATCHING", rating: null }))).toEqual({
      inQueue: true, seen: false, notForMe: false, watching: true, rating: null, status: "WATCHING",
    });
    // Onboarding: WATCHED + ♥
    expect(entryWriteData("movie", applyLegacyChange("movie", emptyState(), "WATCHED", { status: "WATCHED", rating: 3 }))).toEqual({
      inQueue: false, seen: true, notForMe: false, rating: 3, status: "WATCHED",
    });
  });
});
