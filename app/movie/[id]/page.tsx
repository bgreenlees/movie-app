import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PublicHeader from "@/components/layout/PublicHeader";
import Navbar from "@/components/layout/Navbar";
import TitlePage from "@/components/title/TitlePage";
import { loadMovieTitle, parseTitleId, titleMetadata } from "@/lib/titlePage";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = parseTitleId((await params).id);
  return id ? titleMetadata("movie", id) : {};
}

/** The movie's title page as a full page: from a shared link, a refresh or a new tab (#245 spec §1). */
export default async function MoviePage({ params }: Props) {
  const id = parseTitleId((await params).id);
  if (!id) notFound();
  const loaded = await loadMovieTitle(id);
  if (!loaded) notFound();

  return (
    <div className="min-h-screen bg-bg">
      {loaded.isLoggedIn ? <Navbar /> : <PublicHeader isLoggedIn={false} />}
      <main id="main-content">
        <TitlePage variant="page" data={loaded.data} isLoggedIn={loaded.isLoggedIn} hasServices={loaded.hasServices} />
      </main>
    </div>
  );
}
