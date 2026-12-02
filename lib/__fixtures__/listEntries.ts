// Golden fixtures for the "Rate it or queue it" work (spec docs/specs/rate-or-queue.md §6, task 1).
//
// Two people's movie and TV list rows, shaped like the rows Prisma returns, covering EVERY
// status x rating combination that can exist today (including NOT_INTERESTED with a rating,
// WANT_TO_WATCH with a rating, TV WATCHING with progress, and out-of-range ratings 0, 4, 999).
// The recommendation readers are pinned against these before the schema changes; later tasks
// must put the same fixtures through backfill -> entryFlags -> legacyStatus and get the same
// rows, so the snapshots never move.
//
// Everything here is deterministic: fixed dates, ids derived from the combination's position.

export const MOVIE_STATUSES = ["WANT_TO_WATCH", "WATCHED", "NOT_INTERESTED"] as const;
export const TV_STATUSES = ["WANT_TO_WATCH", "WATCHING", "WATCHED", "NOT_INTERESTED"] as const;
// WatchStatus (movies) has no WATCHING today; the TV enum does. See prisma/schema.prisma.

/** Valid 1-3, unrated, and the out-of-range values old data can hold (security finding F5). */
export const RATINGS: readonly (number | null)[] = [null, 0, 1, 2, 3, 4, 999];

export type Person = "me" | "partner";

// Genre ids per fixture, cycled. Mixes movie ids and TV-only ids (10765 Sci-Fi & Fantasy, 10759
// Action & Adventure) so traits for both media types are exercised.
const MOVIE_GENRES = [[18], [28, 12], [35], [27, 53], [16, 10751], [878], [80, 18]];
const TV_GENRES = [[18], [10759], [35], [10765], [16, 10751], [80, 18], [9648]];

const BASE_TIME = Date.UTC(2026, 0, 1);
const DAY = 86_400_000;

export interface MovieRow {
  id: string;
  userId: string;
  movieId: number;
  status: string;
  addedAt: Date;
  watchedAt: Date | null;
  platform: string | null;
  watchType: string | null;
  rating: number | null;
  review: string | null;
  movie: { title: string; posterPath: string; releaseDate: string; overview: string; genres: { id: number }[] };
}

export interface TVRow {
  id: string;
  userId: string;
  tvShowId: number;
  status: string;
  addedAt: Date;
  platform: string | null;
  rating: number | null;
  review: string | null;
  currentSeason: number | null;
  currentEpisode: number | null;
  tvShow: { name: string; posterPath: string; firstAirDate: string; overview: string; genres: { id: number }[] };
}

/**
 * Both people have every title (same tmdb id), but the partner's status is the next one along
 * and its rating the next one along, so the pair covers many different status pairs
 * (e.g. me WATCHED 3 + partner WANT_TO_WATCH 2) instead of identical rows.
 */
function pick<T>(list: readonly T[], i: number, who: Person): T {
  return list[(i + (who === "me" ? 0 : 1)) % list.length];
}

export function movieRows(who: Person): MovieRow[] {
  const rows: MovieRow[] = [];
  let i = 0;
  for (const s of MOVIE_STATUSES) {
    for (const r of RATINGS) {
      const movieId = 1000 + i;
      const status = who === "me" ? s : pick(MOVIE_STATUSES, i, who);
      const rating = who === "me" ? r : pick(RATINGS, i, who);
      rows.push({
        id: `${who}-m${movieId}`,
        userId: who,
        movieId,
        status,
        addedAt: new Date(BASE_TIME + (who === "me" ? i : 40 - i) * DAY),
        watchedAt: status === "WATCHED" ? new Date(BASE_TIME + i * DAY) : null,
        platform: null,
        watchType: null,
        rating,
        review: null,
        movie: {
          title: `Movie ${movieId}`,
          posterPath: `/m${movieId}.jpg`,
          releaseDate: `20${10 + (i % 15)}-06-01`,
          overview: `Overview ${movieId}`,
          genres: MOVIE_GENRES[i % MOVIE_GENRES.length].map((id) => ({ id })),
        },
      });
      i++;
    }
  }
  return rows;
}

export function tvRows(who: Person): TVRow[] {
  const rows: TVRow[] = [];
  let i = 0;
  for (const s of TV_STATUSES) {
    for (const r of RATINGS) {
      const tvShowId = 2000 + i;
      const status = who === "me" ? s : pick(TV_STATUSES, i, who);
      const rating = who === "me" ? r : pick(RATINGS, i, who);
      const watching = status === "WATCHING";
      rows.push({
        id: `${who}-t${tvShowId}`,
        userId: who,
        tvShowId,
        status,
        addedAt: new Date(BASE_TIME + (who === "me" ? i : 40 - i) * DAY),
        platform: null,
        rating,
        review: null,
        currentSeason: watching ? 1 + (i % 3) : null,
        currentEpisode: watching ? 2 + (i % 5) : null,
        tvShow: {
          name: `Show ${tvShowId}`,
          posterPath: `/t${tvShowId}.jpg`,
          firstAirDate: `20${10 + (i % 15)}-03-01`,
          overview: `Overview ${tvShowId}`,
          genres: TV_GENRES[i % TV_GENRES.length].map((id) => ({ id })),
        },
      });
      i++;
    }
  }
  return rows;
}

/** A prisma `findMany` fake over fixture rows: honours `where.rating` and `orderBy.rating`, nothing else. */
export function fakeFindMany<T extends { rating: number | null }>(rows: readonly T[]) {
  return async (args?: {
    where?: { rating?: { not?: null; gte?: number } };
    orderBy?: { rating?: "desc" };
  }): Promise<T[]> => {
    let out = [...rows];
    const rf = args?.where?.rating;
    if (rf && "not" in rf) out = out.filter((r) => r.rating !== null);
    if (args?.orderBy?.rating === "desc") out.sort((a, b) => (b.rating ?? -Infinity) - (a.rating ?? -Infinity));
    return out;
  };
}
