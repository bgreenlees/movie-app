"use client";

import { Check, Heart, Plus, ThumbsDown, ThumbsUp } from "lucide-react";
import toast from "react-hot-toast";
import { useEntryActions } from "@/components/detail/useEntryActions";
import { nextRating, normalizeRating, type CardEntry, type RateKind } from "@/lib/detailRating";

// The strip attached under every poster (docs/design/237-poster-actions/spec.md §5, direction c):
//   [ 👎  👍  ♥ | + ]
// Colour only for a state: blue = liked, red = loved, text colour = didn't like, solid purple = on
// your watchlist. A selected icon is also filled, so colour is never the only signal.

const CELL =
  "flex items-center justify-center transition-[color,transform] duration-150 active:[&>svg]:scale-[0.88] motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-[3px] focus-visible:outline-focus";

export const RATING_OPTIONS = [
  { value: 1, label: "Didn't like", Icon: ThumbsDown, on: "text-text" },
  { value: 2, label: "Like", Icon: ThumbsUp, on: "text-like" },
  { value: 3, label: "Love", Icon: Heart, on: "text-love" },
] as const;

export interface PosterStripProps {
  title: string;
  rating: number | null | undefined;
  inQueue: boolean;
  /** My lists are still loading: nothing selected, taps do nothing. */
  disabled?: boolean;
  onRate?: (value: number) => void;
  onToggleWatchlist?: () => void;
}

/** The strip's look, with no state of its own (also the loading placeholder). */
export function PosterStrip({ title, rating, inQueue, disabled = false, onRate, onToggleWatchlist }: PosterStripProps) {
  const current = disabled ? 0 : normalizeRating(rating);
  const queued = !disabled && inQueue;
  const off = disabled ? "cursor-default opacity-60" : "cursor-pointer";
  const watchlistLabel = queued ? `Remove ${title} from your watchlist` : `Add ${title} to your watchlist`;

  return (
    <div className="grid h-11 grid-cols-4 rounded-b-card bg-surface-2 touch-manipulation">
      <div role="group" aria-label={`Your rating for ${title}`} className="col-span-3 grid grid-cols-3">
        {RATING_OPTIONS.map(({ value, label, Icon, on }) => {
          const selected = current === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={selected}
              aria-label={label}
              title={label}
              aria-disabled={disabled || undefined}
              onClick={disabled ? undefined : () => onRate?.(value)}
              className={`${CELL} ${off} ${value === 1 ? "rounded-bl-card" : ""} ${
                selected ? on : "text-muted hover:text-text"
              }`}
            >
              <Icon size={20} strokeWidth={2} fill={selected ? "currentColor" : "none"} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-pressed={queued}
        aria-label={watchlistLabel}
        title={watchlistLabel}
        aria-disabled={disabled || undefined}
        onClick={disabled ? undefined : onToggleWatchlist}
        className={`${CELL} ${off} rounded-br-card ${
          queued ? "bg-accent text-white hover:bg-accent-hover" : "text-muted hover:text-text"
        }`}
      >
        {queued ? (
          <Check size={20} strokeWidth={2.5} aria-hidden="true" />
        ) : (
          <Plus size={20} strokeWidth={2} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

interface PosterActionsProps {
  kind: RateKind;
  titleId: number;
  title: string;
  /** My row when this strip mounted (null: not on a list). Remount it when the page reloads it. */
  initial: CardEntry | null;
  /** Called with the saved row (null: removed) after each successful write. */
  onSaved?: (entry: CardEntry | null) => void;
}

/**
 * Rate or add to the watchlist from the grid, without opening the card. Uses the same actions as
 * the card and the detail page: a rating alone marks the title seen and never adds it to the
 * watchlist. Every tap shows at once; a failed save goes back and says so.
 */
export default function PosterActions({ kind, titleId, title, initial, onSaved }: PosterActionsProps) {
  const { entry, rate, setQueue } = useEntryActions({ kind, titleId, initial, onSaved });
  const current = normalizeRating(entry?.rating);
  return (
    <PosterStrip
      title={title}
      rating={entry?.rating}
      inQueue={!!entry?.inQueue}
      onRate={(value) => {
        rate(nextRating(current, value)).catch(() => toast.error("Couldn't save your rating"));
      }}
      onToggleWatchlist={() => setQueue(!entry?.inQueue)}
    />
  );
}

/**
 * A value key for a row, so a strip remounts (and picks up the new state) when the page reloads
 * my lists, but keeps its own optimistic state while the page's copy is unchanged.
 */
export function entryKey(entry: CardEntry | null | undefined): string {
  if (entry === undefined) return "loading";
  if (!entry) return "none";
  return `${entry.id}:${normalizeRating(entry.rating)}:${entry.inQueue ? 1 : 0}`;
}
