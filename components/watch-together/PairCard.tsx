"use client";

import PosterCard, { POSTER_GRID } from "@/components/ui/PosterCard";
import { yearMeta } from "@/lib/posterCard";
import type { CardEntry } from "@/lib/detailRating";

export interface PairCardTitle {
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string | null;
  date: string | null;
  overview?: string;
}

/**
 * One title on the Watch Together page, movie or TV: a PosterCard with an
 * optional "why" line under the caption.
 */
export default function PairCard({
  item,
  caption,
  entry,
  onChange,
  onTrailer,
}: {
  item: PairCardTitle;
  /** One "why" line, e.g. "On both your lists" */
  caption?: string;
  /** My row for this title (null: not listed; undefined: my lists are still loading). */
  entry: CardEntry | null | undefined;
  /** Called after the poster card saves a change to my lists. */
  onChange: () => void;
  onTrailer: () => void;
}) {
  return (
    <PosterCard
      id={item.id}
      mediaType={item.mediaType}
      title={item.title}
      posterPath={item.posterPath}
      overview={item.overview}
      meta={yearMeta(item.date, item.mediaType)}
      entry={entry}
      onChange={onChange}
      onTrailer={onTrailer}
    >
      {caption && (
        <p className="mt-1 line-clamp-3 text-[13px] leading-[18px] text-text" title={caption}>
          {caption}
        </p>
      )}
    </PosterCard>
  );
}

/** The poster grid rule, kept under its old name for the Watch Together pages. */
export const PAIR_GRID = POSTER_GRID;
