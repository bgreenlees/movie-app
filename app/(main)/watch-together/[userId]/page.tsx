import { redirect } from "next/navigation";
import { whatToWatchWith } from "@/lib/watchWith";

/**
 * The pair's shelves now live on What to Watch (one page for the two of you).
 * This route stays so old links and bookmarks land there.
 */
export default async function WatchTogetherRedirect({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  redirect(whatToWatchWith(userId));
}
