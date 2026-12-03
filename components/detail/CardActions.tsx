"use client";

import DetailRating from "@/components/detail/DetailRating";
import NoteLine from "@/components/detail/NoteLine";
import QueueButton from "@/components/detail/QueueButton";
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
 * The poster card's actions (#184 option D with the rate/queue changes,
 * docs/design/218-rate-or-queue/spec.md §3):
 *
 *   [ ▶ ] [ 👎 👍 ♥ ] [ + Queue ]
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
        <TrailerButton
          id={titleId}
          title={title}
          mediaType={kind}
          className={`${heroButtonBase} ${heroSecondaryColors} w-11 shrink-0 px-0 sm:w-auto sm:px-[18px]`}
          labelClassName="hidden sm:inline"
        />
        <DetailRating title={title} rating={entry?.rating} onRate={rate} compact />
        <QueueButton
          title={title}
          inQueue={!!entry?.inQueue}
          onToggle={() => setQueue(!entry?.inQueue)}
          sizeClassName="min-w-0 flex-1 px-2 sm:flex-none sm:px-5"
        />
      </div>
      <NoteLine title={title} note={entry?.review ?? null} onSave={saveNote} aside={notForMe} />
    </div>
  );
}
