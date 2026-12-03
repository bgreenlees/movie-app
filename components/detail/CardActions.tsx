"use client";

import DetailRating from "@/components/detail/DetailRating";
import NoteLine from "@/components/detail/NoteLine";
import WatchlistButton from "@/components/detail/WatchlistButton";
import TrailerButton from "@/components/ui/TrailerButton";
import { heroButtonBase, heroSecondaryColors } from "@/components/detail/buttonStyles";
import { useEntryActions } from "@/components/detail/useEntryActions";
import { normalizeRating, type CardEntry, type RateKind } from "@/lib/detailRating";

interface CardActionsProps {
  kind: RateKind;
  titleId: number;
  title: string;
  /** My row when the card opened. Mount with `key={titleId}` so a swap starts fresh. */
  initial: CardEntry | null;
  onSaved: (entry: CardEntry | null) => void;
  /** Closes the card ("Not for me" hides the title and closes it). */
  onClose: () => void;
}

/**
 * The poster card's actions, in the same order as the poster strip and the detail page
 * (docs/design/237-poster-actions/spec.md §5):
 *
 *   [ 👎 👍 ♥ ] [ + Watchlist      ]
 *   [          ▷ Trailer           ]
 *     ✎ Add a note    ⊘ Not for me     ← "Not for me" only while unrated
 */
export default function CardActions({ kind, titleId, title, initial, onSaved, onClose }: CardActionsProps) {
  const { entry, rate, setQueue, setNotForMe, saveNote } = useEntryActions({ kind, titleId, initial, onSaved });
  const rated = normalizeRating(entry?.rating) > 0;

  const notForMe = rated ? null : entry?.notForMe ? (
    <span className="inline-flex h-11 items-center gap-1 px-1 text-sm text-muted">
      Hidden from your picks ·
      <button type="button" onClick={() => setNotForMe(false)} className="h-11 font-medium text-accent-text">
        Show again
      </button>
    </span>
  ) : (
    <button
      type="button"
      onClick={() => {
        setNotForMe(true);
        onClose();
      }}
      className="inline-flex h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted"
    >
      <span aria-hidden="true">⊘</span>
      Not for me
    </button>
  );

  return (
    <div className="mb-4">
      <div className="flex items-center gap-1.5">
        <DetailRating title={title} rating={entry?.rating} onRate={rate} />
        <WatchlistButton
          title={title}
          inQueue={!!entry?.inQueue}
          onToggle={() => setQueue(!entry?.inQueue)}
          sizeClassName="h-12 min-w-0 flex-1 px-2 sm:flex-none sm:px-5"
        />
      </div>
      <TrailerButton
        id={titleId}
        title={title}
        mediaType={kind}
        className={`${heroButtonBase} ${heroSecondaryColors} mt-1.5 w-full px-[18px]`}
      />
      <NoteLine title={title} note={entry?.review ?? null} onSave={saveNote} aside={notForMe} />
    </div>
  );
}
