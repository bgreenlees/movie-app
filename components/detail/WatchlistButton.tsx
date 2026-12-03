"use client";

import { Check, Plus } from "lucide-react";
import { heroButtonBase, heroPrimaryColors, heroSecondaryColors } from "@/components/detail/buttonStyles";

interface WatchlistButtonProps {
  title: string;
  inQueue: boolean;
  onToggle: () => void;
  /** Padding and width classes in place of the hero's own. */
  sizeClassName?: string;
}

/**
 * "+ Watchlist" / "✓ On watchlist": one tap toggles it, independent of the rating. On is solid
 * purple, like the poster strip's cell: purple means "on your list", so the off state is the quiet
 * secondary button rather than a purple "press me" (#237 spec §5).
 */
export default function WatchlistButton({ title, inQueue, onToggle, sizeClassName = "px-5" }: WatchlistButtonProps) {
  const label = inQueue ? `Remove ${title} from your watchlist` : `Add ${title} to your watchlist`;
  return (
    <button
      type="button"
      aria-pressed={inQueue}
      // The visible text is the accessible name (WCAG 2.5.3, label in name); the title adds the
      // full sentence for mouse users.
      title={label}
      onClick={onToggle}
      className={`${heroButtonBase} ${inQueue ? heroPrimaryColors : heroSecondaryColors} ${sizeClassName} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus`}
    >
      {inQueue ? <Check size={18} strokeWidth={2.5} aria-hidden="true" /> : <Plus size={18} strokeWidth={2.5} aria-hidden="true" />}
      <span>{inQueue ? "On watchlist" : "Watchlist"}</span>
    </button>
  );
}
