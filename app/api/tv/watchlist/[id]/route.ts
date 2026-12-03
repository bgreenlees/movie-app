import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { TVWatchStatus } from "@prisma/client";
import {
  parseEnum,
  parsePlatform,
  parseProgress,
  parseRating,
  parseReview,
  readJsonObject,
} from "@/lib/validation";
import {
  STALE_WRITE_ATTEMPTS,
  entryState,
  isStaleWrite,
  tvWriteData,
  unchangedSince,
} from "@/lib/entryState";
import { hasFlags, parseFlags, resolveChange, withFlags } from "@/lib/listRequest";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const userId = session.user.id as string;
    const { id } = await params;

    // Validate the body before touching the database. Fields left out are
    // untouched; null clears a field.
    const body = await readJsonObject(req);
    if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
    const b = body.value;
    const status = b.status === undefined ? undefined : parseEnum(b.status, Object.values(TVWatchStatus), "status");
    const platform = b.platform === undefined ? undefined : parsePlatform(b.platform);
    const rating = b.rating === undefined ? undefined : parseRating(b.rating);
    const review = b.review === undefined ? undefined : parseReview(b.review);
    const currentSeason = b.currentSeason === undefined ? undefined : parseProgress(b.currentSeason, "currentSeason");
    const currentEpisode = b.currentEpisode === undefined ? undefined : parseProgress(b.currentEpisode, "currentEpisode");
    const flags = parseFlags("tv", b);
    for (const r of [status, platform, rating, review, currentSeason, currentEpisode, flags]) {
      if (r && !r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    }

    const flagInput = flags.ok ? flags.value : {};
    const useFlags = hasFlags(flagInput);

    // Read, compute the new state, then write only if the row is still as read (otherwise
    // re-read and retry): `status` is derived from the flags, so a stale read must not win.
    for (let attempt = 0; attempt < STALE_WRITE_ATTEMPTS; attempt++) {
      const existing = await prisma.tVWatchlistEntry.findUnique({ where: { id } });
      if (!existing || existing.userId !== userId) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      // Status, rating and flags go through lib/entryState.ts so the flags and `status` stay in
      // step. Old clients (status / rating only) get the results they always got.
      const stateChange = status?.ok || rating?.ok || useFlags;
      const next = stateChange
        ? resolveChange("tv", entryState("tv", existing), existing.status, {
            ...(status?.ok && { status: status.value }),
            ...(rating?.ok && { rating: rating.value }),
            flags: flagInput,
          })
        : null;

      // Nothing left on the row (e.g. taken off the queue before it was seen): remove it.
      if (next === "delete") {
        const { count } = await prisma.tVWatchlistEntry.deleteMany({
          where: { id, userId, ...unchangedSince("tv", existing) },
        });
        if (count === 0) continue;
        return NextResponse.json({ deleted: true });
      }
      const stateData = next ? tvWriteData(next) : {};

      try {
        const entry = await prisma.tVWatchlistEntry.update({
          where: { id, userId, ...(stateChange && unchangedSince("tv", existing)) },
          data: {
            ...stateData,
            ...(platform?.ok && { platform: platform.value }),
            ...(review?.ok && { review: review.value }),
            ...(currentSeason?.ok && { currentSeason: currentSeason.value }),
            ...(currentEpisode?.ok && { currentEpisode: currentEpisode.value }),
          },
          include: { tvShow: true },
        });
        return NextResponse.json({ entry: withFlags("tv", entry) });
      } catch (error) {
        if (stateChange && isStaleWrite(error)) continue;
        throw error;
      }
    }

    return NextResponse.json({ error: "The entry changed, please try again" }, { status: 409 });
  } catch (error) {
    console.error("TV watchlist update error:", error);
    return NextResponse.json({ error: "Failed to update TV watchlist entry" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const userId = session.user.id as string;
    const { id } = await params;

    const existing = await prisma.tVWatchlistEntry.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await prisma.tVWatchlistEntry.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("TV watchlist delete error:", error);
    return NextResponse.json({ error: "Failed to delete TV watchlist entry" }, { status: 500 });
  }
}
