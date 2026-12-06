import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { TVWatchStatus } from "@prisma/client";
import { tmdb } from "@/lib/tmdb";
import {
  parseEnum,
  parseId,
  parsePlatform,
  firstError,
  parseProgress,
  parseRating,
  parseReview,
  readJsonObject,
} from "@/lib/validation";
import { STALE_WRITE_ATTEMPTS, emptyState, entryState, isStaleWrite, isUniqueViolation, tvWriteData, unchangedSince } from "@/lib/entryState";
import { RATED_ORDER, createRequest, parseFlags, parseList, resolveChange, tvListWhere, withFlags } from "@/lib/listRequest";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const userId = session.user.id as string;
    const status = req.nextUrl.searchParams.get("status");
    const listResult = parseList("tv", req.nextUrl.searchParams.get("list"));
    if (!listResult.ok) return NextResponse.json({ error: listResult.error }, { status: 400 });
    const list = listResult.value;
    if (list && status) {
      return NextResponse.json({ error: "Send list or status, not both" }, { status: 400 });
    }
    // Reject unknown statuses up front; passing an arbitrary string to Prisma
    // makes the query throw and surfaces as a 500 instead of a 400.
    if (status && !(Object.values(TVWatchStatus) as string[]).includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const rows = await prisma.tVWatchlistEntry.findMany({
      where: {
        userId,
        ...(list ? tvListWhere(list) : status ? { status: status as TVWatchStatus } : {}),
      },
      include: { tvShow: true },
      orderBy: list === "rated" ? [RATED_ORDER, { updatedAt: "desc" }] : { updatedAt: "desc" },
    });
    const entries = rows.map((r) => withFlags("tv", r));

    return NextResponse.json({ entries });
  } catch (error) {
    console.error("TV watchlist fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch TV watchlist" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const userId = session.user.id as string;
    const body = await readJsonObject(req);
    if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
    const b = body.value;
    const tvShowIdResult = parseId(b.tvShowId, "tvShowId");
    // `status` is optional. Without it (and without the new flags) a show is added to the queue.
    const statusResult =
      b.status === undefined || b.status === null
        ? ({ ok: true, value: undefined } as const)
        : parseEnum(b.status, Object.values(TVWatchStatus), "status");
    const flagsResult = parseFlags("tv", b);
    // Fields left out are kept on an existing row (an add never wipes a rating or progress).
    const platform = parsePlatform(b.platform);
    const rating = b.rating === undefined ? undefined : parseRating(b.rating);
    const review = parseReview(b.review);
    const currentSeason = parseProgress(b.currentSeason, "currentSeason");
    const currentEpisode = parseProgress(b.currentEpisode, "currentEpisode");
    if (
      !tvShowIdResult.ok ||
      !statusResult.ok ||
      !flagsResult.ok ||
      !platform.ok ||
      (rating && !rating.ok) ||
      !review.ok ||
      !currentSeason.ok ||
      !currentEpisode.ok
    ) {
      const error = firstError(
        tvShowIdResult,
        statusResult,
        flagsResult,
        platform,
        ...(rating ? [rating] : []),
        review,
        currentSeason,
        currentEpisode
      );
      return NextResponse.json({ error }, { status: 400 });
    }
    const tvShowId = tvShowIdResult.value;

    // Upsert TV show in DB
    let tvShow = await prisma.tVShow.findUnique({ where: { id: tvShowId } });
    if (!tvShow) {
      const tmdbShow = await tmdb.getTVShowDetails(tvShowId);
      tvShow = await prisma.tVShow.create({
        data: {
          id: tmdbShow.id,
          name: tmdbShow.name,
          posterPath: tmdbShow.poster_path,
          firstAirDate: tmdbShow.first_air_date,
          overview: tmdbShow.overview,
          genres: tmdbShow.genres,
        },
      });
    }

    // Upsert watchlist entry (adding a show that's already on a list updates it). Flags and
    // `status` are written together (lib/entryState.ts). Old clients (status / rating only) get
    // the status and rating they sent; new ones get the flag rules, where "nothing left" deletes.
    const change = { ...createRequest(statusResult.value, rating?.value, flagsResult.value), rating: rating?.value };
    const progress = {
      ...(b.platform !== undefined && { platform: platform.value }),
      ...(b.review !== undefined && { review: review.value }),
      ...(b.currentSeason !== undefined && { currentSeason: currentSeason.value }),
      ...(b.currentEpisode !== undefined && { currentEpisode: currentEpisode.value }),
    };
    const where = { userId_tvShowId: { userId, tvShowId } };
    // Read, compute the new state, then write only if the row is still as read (otherwise
    // re-read and retry), the same guard as PATCH: two quick requests (a double tap) must not
    // overwrite each other's flags from a stale read.
    for (let attempt = 0; attempt < STALE_WRITE_ATTEMPTS; attempt++) {
      const existing = await prisma.tVWatchlistEntry.findUnique({ where });
      const next = resolveChange(
        "tv",
        existing ? entryState("tv", existing) : emptyState(),
        existing ? existing.status : "WANT_TO_WATCH",
        change,
      );
      if (next === "delete") {
        if (!existing) {
          return NextResponse.json({ error: "Nothing to add: set inQueue, seen, notForMe or watching" }, { status: 400 });
        }
        const { count } = await prisma.tVWatchlistEntry.deleteMany({
          where: { id: existing.id, userId, ...unchangedSince("tv", existing) },
        });
        if (count === 0) continue;
        return NextResponse.json({ deleted: true });
      }
      try {
        const entry = existing
          ? await prisma.tVWatchlistEntry.update({
              where: { id: existing.id, userId, ...unchangedSince("tv", existing) },
              data: { ...tvWriteData(next), ...progress },
              include: { tvShow: true },
            })
          : await prisma.tVWatchlistEntry.create({
              data: {
                userId,
                tvShowId,
                ...tvWriteData(next),
                platform: platform.value,
                review: review.value,
                currentSeason: currentSeason.value,
                currentEpisode: currentEpisode.value,
              },
              include: { tvShow: true },
            });
        return NextResponse.json({ entry: withFlags("tv", entry) }, { status: 201 });
      } catch (error) {
        // The row changed or was deleted since it was read (P2025), or another request created
        // it first (P2002): read again and retry.
        if (isStaleWrite(error) || isUniqueViolation(error)) continue;
        throw error;
      }
    }

    return NextResponse.json({ error: "The entry changed, please try again" }, { status: 409 });
  } catch (error) {
    console.error("TV watchlist add error:", error);
    return NextResponse.json({ error: "Failed to add TV show to watchlist" }, { status: 500 });
  }
}
