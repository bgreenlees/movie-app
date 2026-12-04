import { notFound } from "next/navigation";
import Sheet from "@/components/title/Sheet";
import TitlePage from "@/components/title/TitlePage";
import { loadMovieTitle, parseTitleId } from "@/lib/titlePage";

/**
 * A poster tapped on a signed-in page: the same title page, as a sheet over the grid (an
 * intercepted route, #245 spec §1). A link, refresh or new tab gets app/movie/[id] instead.
 */
export default async function MovieSheet({ params }: { params: Promise<{ id: string }> }) {
  const id = parseTitleId((await params).id);
  if (!id) notFound();
  const loaded = await loadMovieTitle(id);
  if (!loaded) notFound();
  return (
    <Sheet>
      <TitlePage variant="sheet" data={loaded.data} isLoggedIn={loaded.isLoggedIn} hasServices={loaded.hasServices} />
    </Sheet>
  );
}
