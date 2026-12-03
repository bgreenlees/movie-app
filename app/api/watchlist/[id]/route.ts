import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { WatchStatus } from "@prisma/client";
import {
  parseEnum,
  parsePlatform,
  parseRating,
  parseReview,
  parseWatchType,
  readJsonObject,
} from "@/lib/validation";
import {
  STALE_WRITE_ATTEMPTS,
  entryState,
  isStaleWrite,
  movieWriteData,
  unchangedSince,
} from "@/lib/entryState";
import { hasFlags, parseFlags, resolveChange, withFlags } from "@/lib/listRequest";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id as string;
    const { id } = await params;

    // Validate the body before touching the database. Fields left out are
    // untouched; null clears a field.
    const body = await readJsonObject(req);
    if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
    const b = body.value;
    const status = b.status === undefined ? undefined : parseEnum(b.status, Object.values(WatchStatus), "status");
    const platform = b.platform === undefined ? undefined : parsePlatform(b.platform);
    const watchType = b.watchType === undefined ? undefined : parseWatchType(b.watchType);
    const rating = b.rating === undefined ? undefined : parseRating(b.rating);
    const review = b.review === undefined ? undefined : parseReview(b.review);
    const flags = parseFlags("movie", b);
    for (const r of [status, platform, watchType, rating, review, flags]) {
      if (r && !r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    }

    const flagInput = flags.ok ? flags.value : {};
    const useFlags = hasFlags(flagInput);

    // Read, compute the new state, then write only if the row is still as read (otherwise
    // re-read and retry): `status` is derived from the flags, so a stale read must not win.
    for (let attempt = 0; attempt < STALE_WRITE_ATTEMPTS; attempt++) {
      // Verify the entry belongs to the user
      const existingEntry = await prisma.watchlistEntry.findUnique({
        where: { id },
      });

      if (!existingEntry || existingEntry.userId !== userId) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      // Status, rating and flags go through lib/entryState.ts so the flags and `status` stay in
      // step. Old clients (status / rating only) get the results they always got.
      const stateChange = status?.ok || rating?.ok || useFlags;
      const current = entryState("movie", existingEntry);
      const next = stateChange
        ? resolveChange("movie", current, existingEntry.status, {
            ...(status?.ok && { status: status.value }),
            ...(rating?.ok && { rating: rating.value }),
            flags: flagInput,
          })
        : null;

      // Nothing left on the row (e.g. taken off the queue before it was seen): remove it.
      if (next === "delete") {
        const { count } = await prisma.watchlistEntry.deleteMany({
          where: { id, userId, ...unchangedSince("movie", existingEntry) },
        });
        if (count === 0) continue;
        return NextResponse.json({ deleted: true });
      }
      const stateData = next ? movieWriteData(next) : {};
      // watchedAt follows `seen` (set when it turns true, cleared when it turns false). An explicit
      // old-style `status` of WATCHED / WANT_TO_WATCH keeps its old rule.
      const seenNow = next && !current.seen && next.seen ? new Date() : next && current.seen && !next.seen ? null : undefined;
      const watchedAt =
        status?.ok && !useFlags && status.value === "WATCHED"
          ? new Date()
          : status?.ok && !useFlags && status.value === "WANT_TO_WATCH"
            ? null
            : seenNow;

      try {
        const entry = await prisma.watchlistEntry.update({
          where: {
            id,
            userId,
            ...(stateChange && unchangedSince("movie", existingEntry)),
          },
          data: {
            ...stateData,
            ...(watchedAt !== undefined && { watchedAt }),
            ...(platform?.ok && { platform: platform.value }),
            ...(watchType?.ok && { watchType: watchType.value }),
            ...(review?.ok && { review: review.value }),
          },
          include: {
            movie: true,
          },
        });
        return NextResponse.json({ entry: withFlags("movie", entry) });
      } catch (error) {
        if (stateChange && isStaleWrite(error)) continue;
        throw error;
      }
    }

    return NextResponse.json({ error: "The entry changed, please try again" }, { status: 409 });
  } catch (error) {
    console.error("Update watchlist error:", error);
    return NextResponse.json(
      { error: "Failed to update watchlist entry" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id as string;
    const { id } = await params;

    // Verify the entry belongs to the user
    const existingEntry = await prisma.watchlistEntry.findUnique({
      where: { id },
    });

    if (!existingEntry || existingEntry.userId !== userId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await prisma.watchlistEntry.delete({
      where: {
        id,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete watchlist error:", error);
    return NextResponse.json(
      { error: "Failed to delete watchlist entry" },
      { status: 500 }
    );
  }
}
