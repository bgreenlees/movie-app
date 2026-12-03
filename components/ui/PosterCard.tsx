"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { getPosterUrl } from "@/lib/tmdbImages";
import { detailHref, type MediaType } from "@/lib/posterCard";
import { Play } from "lucide-react";
import PosterActions, { PosterStrip, entryKey } from "@/components/ui/PosterActions";
import { RATING_OPTIONS } from "@/components/ui/ratingOptions";
import type { CardEntry } from "@/lib/detailRating";
import MovieDetailModal from "@/components/movies/MovieDetailModal";
import TVShowDetailModal from "@/components/tv/TVShowDetailModal";

export { POSTER_GRID_CLASS as POSTER_GRID } from "../../lib/posterGrid";

export interface PosterCardProps {
  id: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  overview?: string;
  /** Muted line under the title: "2024 · Movie", "S2 · E3" … */
  meta?: string | null;
  /** 0–1 share of the current season watched; draws the 3px accent bar. */
  progress?: number | null;
  /** Top-left chip ("Watching", "Rewatch"). Pass it on My lists only. */
  statusChip?: string | null;
  /** Draws your 1–3 rating's icon after the chip text, in its colour ("Rewatch ♥"). */
  chipRating?: number | null;
  /**
   * My row for this title: drives the strip under the poster (rating, watchlist).
   * `null` = not on any list; `undefined` = my lists are still loading (the strip is disabled).
   */
  entry?: CardEntry | null;
  /** Called after a strip tap saved (null: the row was removed). The page may update counts. */
  onSaved?: (entry: CardEntry | null) => void;
  /**
   * Called after the card changed my lists, so the page can refresh its marks: when the card
   * closes (some pages drop listed titles, which would unmount an open card), or straight away
   * for a change saved after it closed (a toast's Undo).
   */
  onChange?: () => void;
  /** Shows the Trailer band across the bottom of the poster. Omit when there is none. */
  onTrailer?: () => void;
  /** Extra lines under the caption (e.g. a "why" line, next episode). */
  children?: ReactNode;
}

export default function PosterCard({
  id,
  mediaType,
  title,
  posterPath,
  overview,
  meta,
  progress,
  statusChip,
  chipRating,
  entry,
  onSaved,
  onChange,
  onTrailer,
  children,
}: PosterCardProps) {
  const [detailOpen, setDetailOpen] = useState(false);
  const openRef = useRef(false);
  const changed = useRef(false);

  function openDetail() {
    openRef.current = true;
    setDetailOpen(true);
  }

  function closeDetail() {
    openRef.current = false;
    setDetailOpen(false);
    if (changed.current) {
      changed.current = false;
      onChange?.();
    }
  }

  function handleChange() {
    if (openRef.current) changed.current = true;
    else onChange?.();
  }
  const posterUrl = getPosterUrl(posterPath);
  const href = detailHref(mediaType, id);
  const chip = statusChip ? RATING_OPTIONS.find((o) => o.value === chipRating) : undefined;
  const pct = progress == null ? null : Math.round(progress * 100);

  // A plain click opens the detail modal; new-tab clicks follow the real link.
  function onPosterClick(e: MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    openDetail();
  }

  return (
    <article className="group/card flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-col rounded-card shadow-card">
        <div className="relative aspect-[2/3] rounded-t-card bg-surface-2">
          <Link
            href={href}
            prefetch={false}
            onClick={onPosterClick}
            aria-label={`${title}: details`}
            className="absolute inset-0 select-none overflow-hidden rounded-t-card"
          >
            {posterUrl ? (
              <Image
                src={posterUrl}
                alt=""
                fill
                draggable={false}
                className="object-cover transition-transform duration-150 motion-reduce:transition-none group-hover/card:scale-[1.02]"
                sizes="(max-width: 640px) 50vw, 200px"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center p-3 text-center text-[13px] leading-[18px] text-muted">
                {title}
              </span>
            )}
          </Link>

          {statusChip && (
            <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-chip bg-bg/85 px-2 py-1 text-[12px] font-bold uppercase leading-4 tracking-[0.06em] text-accent-text">
              {statusChip}
              {chip && (
                <chip.Icon size={12} strokeWidth={2.5} fill="currentColor" role="img" aria-label={chip.label} className={chip.on} />
              )}
            </span>
          )}

          {/* Trailer band (spec §5 option 1a): a sibling of the poster link, not inside it. The
              scrim and label are fixed black/white because they sit on the art, in either theme.
              The label is 80% white (owner, #237): ≥ 5.3:1 on pure-white art under the scrim. */}
          {onTrailer && (
            <button
              type="button"
              onClick={onTrailer}
              aria-label={`Watch the trailer for ${title}`}
              className="absolute inset-x-0 bottom-0 z-[1] inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 border-t border-white/20 text-[13px] font-bold text-white/80 transition-colors duration-150 hover:text-white motion-reduce:transition-none before:pointer-events-none before:absolute before:inset-x-0 before:bottom-0 before:-z-[1] before:h-[72px] before:bg-[linear-gradient(to_top,rgb(0_0_0/0.72)_0,rgb(0_0_0/0.66)_36px,transparent_72px)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
            >
              <Play size={14} strokeWidth={2} aria-hidden="true" />
              Trailer
            </button>
          )}
        </div>

        {entry === undefined ? (
          <PosterStrip title={title} rating={null} inQueue={false} disabled />
        ) : (
          <PosterActions
            key={entryKey(entry)}
            kind={mediaType}
            titleId={id}
            title={title}
            initial={entry}
            onSaved={onSaved}
          />
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="truncate text-[15px] font-bold leading-5 text-text" title={title}>
          {/* A second way to the info card (spec §4a). Out of the tab order: the poster link goes
              to the same place. */}
          <Link
            href={href}
            prefetch={false}
            onClick={onPosterClick}
            tabIndex={-1}
            aria-label={`${title}: details`}
            className="hover:underline underline-offset-4"
          >
            {title}
          </Link>
        </h3>
        {meta && <p className="text-[13px] leading-[18px] text-muted">{meta}</p>}
        {pct != null && (
          <div
            role="img"
            aria-label={`${pct}% of season watched`}
            className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-border"
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
          </div>
        )}
        {children}
      </div>

      {mediaType === "movie" ? (
        <MovieDetailModal
          movieId={detailOpen ? id : null}
          movieTitle={title}
          posterPath={posterPath}
          overview={overview}
          onClose={closeDetail}
          onChange={handleChange}
        />
      ) : (
        <TVShowDetailModal
          tvId={detailOpen ? id : null}
          tvName={title}
          posterPath={posterPath}
          overview={overview}
          onClose={closeDetail}
          onChange={handleChange}
        />
      )}
    </article>
  );
}
