"use client";

import { useEffect, useState } from "react";

interface TrailerModalProps {
  movieId: number | null;
  movieTitle: string;
  mediaType?: "movie" | "tv";
  onClose: () => void;
}

export default function TrailerModal({ movieId, movieTitle, mediaType = "movie", onClose }: TrailerModalProps) {
  // Store the result together with the request it belongs to. Loading state is
  // derived from that, so the effect never has to reset state synchronously, and
  // a slow response for a previous title can't overwrite the current one.
  const requestKey = movieId ? `${mediaType}:${movieId}` : null;
  const [result, setResult] = useState<{ requestKey: string; trailerKey: string | null } | null>(null);
  const current = result && result.requestKey === requestKey ? result : null;
  const isLoading = requestKey !== null && current === null;
  const trailerKey = current?.trailerKey ?? null;
  const notFound = current !== null && current.trailerKey === null;

  useEffect(() => {
    if (!movieId) return;
    const key = `${mediaType}:${movieId}`;
    let cancelled = false;

    fetch(`/api/${mediaType === "tv" ? "tv" : "movies"}/${movieId}/trailer`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setResult({ requestKey: key, trailerKey: data.key || null });
      })
      .catch(() => {
        if (!cancelled) setResult({ requestKey: key, trailerKey: null });
      });

    return () => {
      cancelled = true;
    };
  }, [movieId, mediaType]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (!movieId) return;
    // Put back whatever was there: the title sheet underneath may have locked scrolling too.
    const { overflow } = document.body.style;
    document.addEventListener("keydown", handleEscape);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = overflow;
    };
  }, [movieId, onClose]);

  if (!movieId) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${movieTitle} trailer`}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/80" />
      <div
        className="relative w-full max-w-4xl rounded-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-4 py-3"
          style={{ backgroundColor: "var(--card-bg)", borderBottom: "1px solid var(--border)" }}
        >
          <h2 className="font-semibold text-sm truncate pr-4" style={{ color: "var(--primary)" }}>
            {movieTitle}
          </h2>
          <button
            onClick={onClose}
            className="shrink-0 hover:opacity-70 transition-opacity"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Video area */}
        <div className="aspect-video bg-black flex items-center justify-center">
          {isLoading && (
            <p className="text-white/60 text-sm">Loading trailer...</p>
          )}
          {notFound && (
            <p className="text-white/60 text-sm">No trailer available</p>
          )}
          {trailerKey && (
            <iframe
              src={`https://www.youtube.com/embed/${trailerKey}?autoplay=1&rel=0`}
              title={`${movieTitle} trailer`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full"
            />
          )}
        </div>
      </div>
    </div>
  );
}
