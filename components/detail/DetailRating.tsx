"use client";

import toast from "react-hot-toast";
import { RATING_OPTIONS } from "@/components/ui/ratingOptions";
import { nextRating, normalizeRating } from "@/lib/detailRating";

interface DetailRatingProps {
  title: string;
  rating: number | null | undefined;
  /** Saves the new rating (0 clears). Should reject if saving fails. */
  onRate: (rating: number) => Promise<void>;
}

/**
 * The rating group in the poster card and on the detail page: the same icons and colours as the
 * poster strip (#237 spec §5). A selected rating is its colour plus the filled icon, nothing else.
 */
export default function DetailRating({ title, rating, onRate }: DetailRatingProps) {
  const current = normalizeRating(rating);

  async function pick(value: number) {
    try {
      await onRate(nextRating(current, value));
    } catch {
      toast.error("Couldn't save your rating");
    }
  }

  return (
    <div
      role="group"
      aria-label={`Your rating for ${title}`}
      className="inline-flex h-12 shrink-0 items-center rounded-control border border-border bg-surface-2 px-1 touch-manipulation"
    >
      {RATING_OPTIONS.map(({ value, label, Icon, on }) => {
        const selected = current === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={selected}
            aria-label={label}
            title={label}
            onClick={() => pick(value)}
            className={`flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-chip px-2 transition-[color,transform] duration-150 active:[&>svg]:scale-[0.88] motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-[3px] focus-visible:outline-focus ${
              selected ? on : "text-muted hover:text-text"
            }`}
          >
            <Icon size={22} strokeWidth={2} fill={selected ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
