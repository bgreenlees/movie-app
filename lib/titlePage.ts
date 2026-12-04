// Server-side data for the title page (#245): one loader for movies and TV, used by the full page
// (app/movie/[id], app/tv/[id]) and by the sheet over the grid (app/(main)/@sheet/(.)movie|tv/[id]),
// so both show exactly the same thing.
import { tmdb } from "./tmdb";
import { auth } from "./auth";
import { getBackdropUrl, getPosterUrl } from "./tmdbImages";
import { getUserServiceIds } from "./userServices";
import { formatRating, formatRuntime, genreList, joinMeta, tvYearSpan, yearOf } from "./detailView";
import { buildWhereToWatch, type WhereToWatchModel } from "./whereToWatch";
import type { RateKind } from "./detailRating";

export interface TitleCredit {
  label: string;
  value: string;
}

export interface TitleCastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

export interface TitleSimilar {
  id: number;
  title: string;
  href: string;
  posterPath: string | null;
  meta: string;
}

export interface TitleNextEpisode {
  season: number;
  episode: number;
  name: string;
  airDate: string | null;
}

export interface TitleSeason {
  number: number;
  name: string;
  episodeCount: number;
  airDate: string | null;
}

export interface TitlePageData {
  kind: RateKind;
  id: number;
  title: string;
  backdropUrl: string | null;
  posterUrl: string | null;
  /** "Movie" or "TV series" (the service now lives in Where to watch). */
  eyebrow: string;
  meta: string;
  tagline: string | null;
  overview: string | null;
  credits: TitleCredit[];
  where: WhereToWatchModel;
  cast: TitleCastMember[];
  similar: TitleSimilar[];
  /** TV only. */
  nextEpisode?: TitleNextEpisode | null;
  /** TV only, without specials. */
  seasons?: TitleSeason[];
}

export interface LoadedTitle {
  data: TitlePageData;
  isLoggedIn: boolean;
  /** Whether the signed-in user has saved any streaming services. */
  hasServices: boolean;
}

/** Parses a route's `[id]` the way parseInt did ("550" and "550-fight-club" → 550); null otherwise. */
export function parseTitleId(raw: string): number | null {
  const match = /^(\d{1,10})/.exec(raw);
  const id = match ? Number(match[1]) : 0;
  return id > 0 ? id : null;
}

async function viewer() {
  const session = await auth();
  const userId = session?.user?.id;
  return { isLoggedIn: !!session?.user, serviceIds: await getUserServiceIds(userId) };
}

export async function loadMovieTitle(movieId: number): Promise<LoadedTitle | null> {
  const [details, providersData, recsData, me] = await Promise.all([
    tmdb.getMovieDetailsWithCredits(movieId).catch(() => null),
    tmdb.getWatchProviders(movieId).catch(() => null),
    tmdb.getMovieRecommendations(movieId).catch(() => null),
    viewer(),
  ]);
  if (!details) return null;

  const director = details.crew.find((c) => c.job === "Director");
  const writers = details.crew
    .filter((c) => c.department === "Writing" && ["Screenplay", "Writer", "Story"].includes(c.job))
    .filter((c, i, all) => all.findIndex((o) => o.id === c.id) === i)
    .slice(0, 3);
  const credits = [
    director && { label: "Director", value: director.name },
    writers.length > 0 && { label: writers.length === 1 ? "Writer" : "Writers", value: writers.map((w) => w.name).join(", ") },
  ].filter((c): c is TitleCredit => !!c);

  return {
    isLoggedIn: me.isLoggedIn,
    hasServices: me.serviceIds.length > 0,
    data: {
      kind: "movie",
      id: movieId,
      title: details.title,
      backdropUrl: getBackdropUrl(details.backdrop_path),
      posterUrl: getPosterUrl(details.poster_path),
      eyebrow: "Movie",
      meta: joinMeta([yearOf(details.release_date), formatRuntime(details.runtime), genreList(details.genres), formatRating(details.vote_average)]),
      tagline: details.tagline,
      overview: details.overview,
      credits,
      where: buildWhereToWatch(providersData?.results?.US, me.serviceIds, details.title),
      cast: details.cast,
      similar: (recsData?.results || []).slice(0, 14).map((rec) => ({
        id: rec.id,
        title: rec.title,
        href: `/movie/${rec.id}`,
        posterPath: rec.poster_path,
        meta: joinMeta([yearOf(rec.release_date), "Movie"]),
      })),
    },
  };
}

export async function loadTVTitle(tvId: number): Promise<LoadedTitle | null> {
  const [details, creditsData, providersData, recsData, me] = await Promise.all([
    tmdb.getTVShowDetails(tvId).catch(() => null),
    tmdb.getTVCredits(tvId).catch(() => ({ cast: [], crew: [] })),
    tmdb.getTVWatchProviders(tvId).catch(() => null),
    tmdb.getTVRecommendations(tvId).catch(() => null),
    viewer(),
  ]);
  if (!details) return null;

  const ended = details.status === "Ended" || details.status === "Canceled";
  const episodeRuntime = details.episode_run_time?.[0] ?? details.last_episode_to_air?.runtime ?? null;
  const seasonCount = details.number_of_seasons
    ? `${details.number_of_seasons} season${details.number_of_seasons === 1 ? "" : "s"}`
    : null;
  const credits = [
    details.status && { label: "Status", value: details.status },
    details.number_of_episodes > 0 && { label: "Episodes", value: String(details.number_of_episodes) },
    details.networks.length > 0 && { label: "Network", value: details.networks.map((n) => n.name).join(", ") },
  ].filter((c): c is TitleCredit => !!c);
  const next = details.next_episode_to_air;

  return {
    isLoggedIn: me.isLoggedIn,
    hasServices: me.serviceIds.length > 0,
    data: {
      kind: "tv",
      id: tvId,
      title: details.name,
      backdropUrl: getBackdropUrl(details.backdrop_path),
      posterUrl: getPosterUrl(details.poster_path),
      eyebrow: "TV series",
      meta: joinMeta([
        tvYearSpan(details.first_air_date, details.last_air_date, ended),
        seasonCount,
        formatRuntime(episodeRuntime),
        genreList(details.genres),
        formatRating(details.vote_average),
      ]),
      tagline: details.tagline,
      overview: details.overview,
      credits,
      where: buildWhereToWatch(providersData?.results?.US, me.serviceIds, details.name),
      cast: (creditsData.cast || []).slice(0, 8),
      similar: (recsData?.results || []).slice(0, 14).map((rec) => ({
        id: rec.id,
        title: rec.name,
        href: `/tv/${rec.id}`,
        posterPath: rec.poster_path,
        meta: joinMeta([yearOf(rec.first_air_date), "TV"]),
      })),
      nextEpisode: next
        ? { season: next.season_number, episode: next.episode_number, name: next.name, airDate: next.air_date }
        : null,
      seasons: details.seasons
        .filter((s) => s.season_number > 0)
        .map((s) => ({ number: s.season_number, name: s.name, episodeCount: s.episode_count, airDate: s.air_date })),
    },
  };
}

export function loadTitle(kind: RateKind, id: number): Promise<LoadedTitle | null> {
  return kind === "movie" ? loadMovieTitle(id) : loadTVTitle(id);
}

/** Page metadata (title, description, share image) for a title. */
export async function titleMetadata(kind: RateKind, id: number) {
  try {
    const d = kind === "movie" ? await tmdb.getMovieDetailsWithCredits(id) : await tmdb.getTVShowDetails(id);
    const title = "title" in d ? d.title : d.name;
    const posterUrl = getPosterUrl(d.poster_path, "original");
    const description = d.overview || undefined;
    return {
      title: `${title} — What's Up Next`,
      description,
      openGraph: { title, description, images: posterUrl ? [posterUrl] : undefined },
      twitter: { card: "summary_large_image" as const, title, description, images: posterUrl ? [posterUrl] : undefined },
    };
  } catch {
    return {};
  }
}
