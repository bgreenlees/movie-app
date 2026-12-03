import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseEnum, parseId, readJsonObject, firstError } from "@/lib/validation";

// "Haven't seen" on the Rate page. Skips live in their own table so they never count as a list
// row (recommendations exclude every listed title). Private to the signed-in user.

async function parseBody(req: NextRequest) {
  const body = await readJsonObject(req);
  if (!body.ok) return { error: body.error } as const;
  const mediaType = parseEnum(body.value.mediaType, ["movie", "tv"] as const, "mediaType");
  const tmdbId = parseId(body.value.tmdbId, "tmdbId");
  if (!mediaType.ok || !tmdbId.ok) return { error: firstError(mediaType, tmdbId) } as const;
  return { mediaType: mediaType.value === "movie" ? ("MOVIE" as const) : ("TV" as const), tmdbId: tmdbId.value };
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id as string;
    const parsed = await parseBody(req);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const key = { userId, mediaType: parsed.mediaType, tmdbId: parsed.tmdbId };
    await prisma.rateSkip.upsert({ where: { userId_mediaType_tmdbId: key }, create: key, update: {} });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Rate skip error:", error);
    return NextResponse.json({ error: "Failed to save" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = session.user.id as string;
    const parsed = await parseBody(req);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    await prisma.rateSkip.deleteMany({ where: { userId, mediaType: parsed.mediaType, tmdbId: parsed.tmdbId } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Rate unskip error:", error);
    return NextResponse.json({ error: "Failed to save" }, { status: 500 });
  }
}
