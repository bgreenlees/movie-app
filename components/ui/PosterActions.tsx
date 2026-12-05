"use client";

import { Check, Plus } from "lucide-react";
import toast from "react-hot-toast";
import { useEntryActions } from "@/components/detail/useEntryActions";
import { RATING_OPTIONS } from "@/components/ui/ratingOptions";
import { nextRating, normalizeRating, type CardEntry, type RateKind } from "@/lib/detailRating";

// The strip attached under every poster (docs/design/237-poster-actions/spec.md §5, direction c):
//   [ 👎  👍  ♥ │ + ]   (a hairline divider sets the ratings apart from Watchlist)
// Colour only for a state: blue = liked, red = loved, text colour = didn't like, solid purple = on
// your watchlist. A selected icon is also filled, so colour is never the only signal.

const CELL =
  "flex items-center justify-center transition-[color,transform] duration-150 active:[&>svg]:scale-[0.88] motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-[3px] focus-visible:outline-focus";

/**
 * How the three ratings are set apart from Watchlist, so it's clear which buttons are ratings
 * (style guide rule 17a). Today: a 1px line in the divider token, inset from top and bottom,
 * drawn on the Watchlist cell so no cell changes width. The owner may pick a different grouping;
 * change it here and both strips follow.
 */
export const STRIP_GROUP_DIVIDER =
  "relative before:pointer-events-none before:absolute before:inset-y-2.5 before:left-0 before:w-px before:bg-[#7c7c86]";

const VARIANTS = {
  /** Under a grid poster: four equal cells, attached to the poster's bottom corners. */
  grid: {
    root: "grid h-11 grid-cols-[3fr_1fr] rounded-b-card bg-surface-2 touch-manipulation",
    firstCell: "rounded-bl-card",
    lastCell: "rounded-br-card",
    icon: 20,
  },
  /** On the title page: full width (max 480px), a card of its own; the Watchlist cell shows its word. */
  wide: {
    root: "grid h-11 w-full max-w-[480px] grid-cols-[3fr_1.6fr] overflow-hidden rounded-card bg-surface-2 shadow-card touch-manipulation",
    firstCell: "",
    lastCell: "",
    icon: 22,
  },
} as const;

export interface PosterStripProps {
  title: string;
  rating: number | null | undefined;
  inQueue: boolean;
  /** My lists are still loading: nothing selected, taps do nothing. */
  disabled?: boolean;
  onRate?: (value: number) => void;
  onToggleWatchlist?: () => void;
  /** "grid" under a poster (default), "wide" on the title page (#245 spec §2). */
  variant?: keyof typeof VARIANTS;
}

/** The strip's look, with no state of its own (also the loading placeholder). */
export function PosterStrip({ title, rating, inQueue, disabled = false, onRate, onToggleWatchlist, variant = "grid" }: PosterStripProps) {
  const v = VARIANTS[variant];
  const wide = variant === "wide";
  const current = disabled ? 0 : normalizeRating(rating);
  const queued = !disabled && inQueue;
  const off = disabled ? "cursor-default opacity-60" : "cursor-pointer";
  const watchlistLabel = queued ? `Remove ${title} from your watchlist` : `Add ${title} to your watchlist`;

  return (
    <div className={v.root}>
      <div role="group" aria-label={`Your rating for ${title}`} className="grid grid-cols-3">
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
              className={`${CELL} ${off} ${value === 1 ? v.firstCell : ""} ${
                selected ? on : "text-muted hover:text-text"
              }`}
            >
              <Icon size={v.icon} strokeWidth={2} fill={selected ? "currentColor" : "none"} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-pressed={queued}
        // On the grid the cell is icon-only, so it needs a name. On the title page its visible word is
        // the name (WCAG 2.5.3), and the title adds the full sentence for mouse users.
        aria-label={wide ? undefined : watchlistLabel}
        title={watchlistLabel}
        aria-disabled={disabled || undefined}
        onClick={disabled ? undefined : onToggleWatchlist}
        className={`${CELL} ${off} ${v.lastCell} ${wide ? "gap-2 text-[15px] font-bold" : ""} ${
          queued ? "bg-accent text-white hover:bg-accent-hover" : `${STRIP_GROUP_DIVIDER} ${wide ? "text-text" : "text-muted hover:text-text"}`
        }`}
      >
        {queued ? (
          <Check size={v.icon} strokeWidth={2.5} aria-hidden="true" />
        ) : (
          <Plus size={v.icon} strokeWidth={2} aria-hidden="true" />
        )}
        {wide && <span>{queued ? "On watchlist" : "Watchlist"}</span>}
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
