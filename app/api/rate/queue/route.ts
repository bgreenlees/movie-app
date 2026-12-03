import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { tmdb } from "@/lib/tmdb";
import {
  buildRatePage,
  decodeCursor,
  encodeCursor,
  titleKey,
  type RateDeps,
  type RateItem,
  type RateSeed,
} from "@/lib/rateQueue";

// The Rate page's queue (spec docs/specs/rate-or-queue.md §5). Everything is scoped to the
// signed-in user; the cursor is opaque and validated; TMDB calls per request are capped in
// lib/rateQueue.ts (≤ 5 recommendation seeds + 1 discover page per type).

const OWN_CAP = 500;
const SEED_CAP = 100;

const deps: RateDeps = {
  async recommendations(media, id) {
    const res = media === "movie" ? await tmdb.getMovieRecommendations(id) : await tmdb.getTVRecommendations(id);
    return res.results;
  },
  async popular(media, page) {
    const res = await tmdb.discover(media, { sort_by: "vote_count.desc", "vote_count.gte": "500" }, page);
    return { results: res.results, totalPages: res.total_pages };
  },
};

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id as string;

    const cursor = decodeCursor(req.nextUrl.searchParams.get("cursor"));
    if (cursor === "invalid") return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });

    const [movies, shows, skips] = await Promise.all([
      prisma.watchlistEntry.findMany({
        where: { userId },
        select: { id: true, status: true, rating: true, watchedAt: true, addedAt: true, movie: true },
        orderBy: [{ addedAt: "desc" }, { id: "asc" }],
      }),
      prisma.tVWatchlistEntry.findMany({
        where: { userId },
        select: { id: true, status: true, rating: true, addedAt: true, tvShow: true },
        orderBy: [{ addedAt: "desc" }, { id: "asc" }],
      }),
      prisma.rateSkip.findMany({ where: { userId }, select: { mediaType: true, tmdbId: true } }),
    ]);

    const excluded = new Set<string>();
    for (const m of movies) excluded.add(titleKey("movie", m.movie.id));
    for (const s of shows) excluded.add(titleKey("tv", s.tvShow.id));
    const skipped = new Set(skips.map((s) => titleKey(s.mediaType === "MOVIE" ? "movie" : "tv", s.tmdbId)));
    for (const key of skipped) excluded.add(key);

    const ownItems: Array<{ at: number; item: RateItem }> = [];
    for (const m of movies) {
      if (m.status !== "WATCHED" || m.rating !== null) continue;
      ownItems.push({
        at: m.addedAt.getTime(),
        item: {
          mediaType: "movie",
          id: m.movie.id,
          entryId: m.id,
          title: m.movie.title,
          posterPath: m.movie.posterPath,
          year: yearOf(m.movie.releaseDate),
          overview: m.movie.overview ?? "",
          reason: "Seen, not rated",
        },
      });
    }
    for (const s of shows) {
      if (s.status !== "WATCHED" || s.rating !== null) continue;
      ownItems.push({
        at: s.addedAt.getTime(),
        item: {
          mediaType: "tv",
          id: s.tvShow.id,
          entryId: s.id,
          title: s.tvShow.name,
          posterPath: s.tvShow.posterPath,
          year: yearOf(s.tvShow.firstAirDate),
          overview: s.tvShow.overview ?? "",
          reason: "Seen, not rated",
        },
      });
    }
    ownItems.sort((a, b) => b.at - a.at);

    const seeds: Array<RateSeed & { at: number }> = [];
    for (const m of movies) {
      if (m.rating === 2 || m.rating === 3) {
        seeds.push({ mediaType: "movie", id: m.movie.id, title: m.movie.title, rating: m.rating, at: (m.watchedAt ?? m.addedAt).getTime() });
      }
    }
    for (const s of shows) {
      if (s.rating === 2 || s.rating === 3) {
        seeds.push({ mediaType: "tv", id: s.tvShow.id, title: s.tvShow.name, rating: s.rating, at: s.addedAt.getTime() });
      }
    }
    seeds.sort((a, b) => b.at - a.at);

    const page = await buildRatePage(
      {
        own: ownItems
          .map((o) => o.item)
          .filter((i) => !skipped.has(titleKey(i.mediaType, i.id)))
          .slice(0, OWN_CAP),
        seeds: seeds.slice(0, SEED_CAP),
        excluded,
      },
      deps,
      cursor,
    );

    return NextResponse.json({
      items: page.items,
      nextCursor: page.nextCursor ? encodeCursor(page.nextCursor) : null,
    });
  } catch (error) {
    console.error("Rate queue error:", error);
    return NextResponse.json({ error: "Failed to load titles to rate" }, { status: 500 });
  }
}

function yearOf(date: string | null): number | null {
  const y = Number.parseInt((date ?? "").slice(0, 4), 10);
  return Number.isFinite(y) && y > 0 ? y : null;
}
