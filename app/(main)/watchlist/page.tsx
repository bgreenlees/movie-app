"use client";

import { Clapperboard, ThumbsUp } from "lucide-react";

import { useEffect, useRef, useState } from "react";
import PosterCard, { POSTER_GRID } from "@/components/ui/PosterCard";
import { posterEntry, yearMeta } from "@/lib/posterCard";
import { rewatchChip } from "@/lib/ratedList";
import RatedTab, { RateItButton } from "@/components/lists/RatedTab";
import AddMovieModal from "@/components/movies/AddMovieModal";
import TrailerModal from "@/components/movies/TrailerModal";
import Skeleton from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import ErrorState from "@/components/ui/ErrorState";
import toast from "react-hot-toast";

type Tab = "queue" | "rated";

interface WatchlistEntry {
  id: string;
  movieId: number;
  status: string;
  inQueue: boolean;
  seen: boolean;
  addedAt: string;
  platform?: string | null;
  watchType?: string | null;
  rating?: number | null;
  review?: string | null;
  movie: {
    id: number;
    title: string;
    posterPath: string | null;
    releaseDate: string | null;
    overview: string | null;
  };
}

// Returns null (after toasting) when the request fails.
async function loadEntries(tab: Tab): Promise<WatchlistEntry[] | null> {
  try {
    const response = await fetch(`/api/watchlist?list=${tab}`);
    if (!response.ok) throw new Error("Failed to fetch");
    const data = await response.json();
    return data.entries || [];
  } catch (error) {
    toast.error("Failed to load movies");
    console.error(error);
    return null;
  }
}

export default function MyMoviesPage() {
  const [activeTab, setActiveTab] = useState<Tab>("queue");
  const [entries, setEntries] = useState<WatchlistEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<WatchlistEntry | null>(null);
  const requestId = useRef(0); // latest load wins; stale responses are dropped
  const [trailerMovie, setTrailerMovie] = useState<{ id: number; title: string } | null>(null);

  // Reset the spinner while rendering when the tab changes
  // (https://react.dev/learn/you-might-not-need-an-effect), not in the effect.
  const [prevTab, setPrevTab] = useState(activeTab);
  if (prevTab !== activeTab) {
    setPrevTab(activeTab);
    setIsLoading(true);
    setLoadFailed(false);
  }

  // Refresh after a mutation (called from event handlers); shows the spinner like a tab switch.
  const fetchEntries = async (tab: Tab) => {
    const id = ++requestId.current;
    setIsLoading(true);
    const loaded = await loadEntries(tab);
    if (id !== requestId.current) return; // a newer load (e.g. tab switch) superseded this one
    if (loaded) setEntries(loaded);
    setLoadFailed(!loaded);
    setIsLoading(false);
  };

  useEffect(() => {
    // Ignore responses that arrive after the tab changed or the page unmounted.
    // Bumping requestId here also invalidates any in-flight fetchEntries refresh.
    let cancelled = false;
    const id = ++requestId.current;
    loadEntries(activeTab).then((loaded) => {
      if (cancelled || id !== requestId.current) return;
      if (loaded) setEntries(loaded);
      setLoadFailed(!loaded);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const renderCard = (entry: WatchlistEntry, unrated = false) => (
    <PosterCard
      key={entry.id}
      id={entry.movie.id}
      mediaType="movie"
      title={entry.movie.title}
      posterPath={entry.movie.posterPath}
      overview={entry.movie.overview ?? undefined}
      meta={yearMeta(entry.movie.releaseDate, "movie")}
      // Watchlist tab: a title on it you've rated is a rewatch. The tab already says the rest.
      statusChip={activeTab === "queue" ? rewatchChip(entry.rating) : null}
      chipRating={entry.rating}
      // Strip taps keep the poster in place with its new state until the next load (spec §5).
      entry={posterEntry("movie", entry, true)}
      onChange={() => fetchEntries(activeTab)}
      onTrailer={() => setTrailerMovie({ id: entry.movie.id, title: entry.movie.title })}
    >
      {unrated && <RateItButton title={entry.movie.title} onClick={() => setSelectedEntry(entry)} />}
    </PosterCard>
  );

  return (
    <div className="max-w-7xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6" style={{ color: "var(--primary)" }}>
        My Movies
      </h1>

      {/* Tab toggle */}
      <div
        className="flex gap-1 mb-6 p-1 rounded-lg w-fit"
        style={{ backgroundColor: "var(--border)" }}
      >
        {(["queue", "rated"] as Tab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className="px-4 py-1.5 rounded-md text-sm font-medium transition-all cursor-pointer"
            style={{
              backgroundColor: activeTab === tab ? "var(--card-bg)" : "transparent",
              color: activeTab === tab ? "var(--foreground)" : "var(--text-muted)",
              boxShadow: activeTab === tab ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
            }}
          >
            {tab === "queue" ? "Watchlist" : "Rated"}
          </button>
        ))}
      </div>

      {isLoading ? (
        <Skeleton label="Loading your movies" />
      ) : loadFailed ? (
        <ErrorState
          title="Couldn't load your movies"
          onRetry={() => fetchEntries(activeTab)}
        />
      ) : activeTab === "rated" ? (
        <RatedTab entries={entries} noun="movies" icon={<ThumbsUp size={28} strokeWidth={1.75} aria-hidden="true" />} renderCard={renderCard} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<Clapperboard size={28} strokeWidth={1.75} aria-hidden="true" />}
          title="Your watchlist is empty"
          body="Tap + under any poster to add it."
          action={{ label: "Browse Discover", href: "/search" }}
        />
      ) : (
        <div className={POSTER_GRID}>{entries.map((entry) => renderCard(entry))}</div>
      )}

      <TrailerModal
        movieId={trailerMovie?.id ?? null}
        movieTitle={trailerMovie?.title ?? ""}
        onClose={() => setTrailerMovie(null)}
      />

      {selectedEntry && (
        <AddMovieModal
          isOpen={!!selectedEntry}
          onClose={() => setSelectedEntry(null)}
          movieId={selectedEntry.movieId}
          movieTitle={selectedEntry.movie.title}
          existingEntry={{
            id: selectedEntry.id,
            status: selectedEntry.status,
            platform: selectedEntry.platform,
            watchType: selectedEntry.watchType,
            rating: selectedEntry.rating,
            review: selectedEntry.review,
          }}
          onSuccess={() => {
            setSelectedEntry(null);
            fetchEntries(activeTab);
          }}
        />
      )}
    </div>
  );
}
