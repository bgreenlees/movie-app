"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { getPosterUrl } from "@/lib/tmdbImages";
import { detailHref, type MediaType } from "@/lib/posterCard";
import PosterActions, { PosterStrip, entryKey } from "@/components/ui/PosterActions";
import { RATING_OPTIONS } from "@/components/ui/ratingOptions";
import type { CardEntry } from "@/lib/detailRating";
import TrailerBand from "@/components/ui/TrailerBand";
import { onTitleSaved } from "@/lib/titleEvents";

export { POSTER_GRID_CLASS as POSTER_GRID } from "../../lib/posterGrid";

export interface PosterCardProps {
  id: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  /** Unused since the title page replaced the card (#245); kept so callers needn't change. */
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
   * Called after the title page (opened from this poster, or any other copy of it) saved a change
   * to my lists, so the page can refresh its marks. The title page is a sheet over the grid, not a
   * child of this card, so refreshing straight away can't close it.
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
  // Keep the latest onChange without re-subscribing on every render.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  useEffect(() => onTitleSaved(mediaType, id, () => onChangeRef.current?.()), [mediaType, id]);

  const posterUrl = getPosterUrl(posterPath);
  const href = detailHref(mediaType, id);
  const chip = statusChip ? RATING_OPTIONS.find((o) => o.value === chipRating) : undefined;
  const pct = progress == null ? null : Math.round(progress * 100);

  return (
    <article className="group/card flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-col rounded-card shadow-card">
        <div className="relative aspect-[2/3] rounded-t-card bg-surface-2">
          <Link
            href={href}
            prefetch={false}
            // A plain tap shows the title page as a sheet over this grid (an intercepted route),
            // so keep the grid's scroll position; new-tab clicks get the full page.
            scroll={false}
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

          {/* Trailer band (#237 spec §5 option 1a): a sibling of the poster link, not inside it. */}
          {onTrailer && <TrailerBand title={title} onClick={onTrailer} />}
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
          {/* A second way to the title page (#237 spec §4a). Out of the tab order: the poster link goes
              to the same place. */}
          <Link
            href={href}
            prefetch={false}
            scroll={false}
            tabIndex={-1}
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

    </article>
  );
}
