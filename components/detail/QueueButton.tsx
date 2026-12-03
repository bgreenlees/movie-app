"use client";

import {
  heroButtonBase,
  heroPrimaryButton,
  heroPrimaryColors,
  heroSecondaryButton,
  heroSecondaryColors,
} from "@/components/detail/buttonStyles";
import { CheckIcon, PlusIcon } from "@/components/detail/icons";

interface QueueButtonProps {
  title: string;
  inQueue: boolean;
  onToggle: () => void;
  /** Padding and width classes in place of the hero's own (the poster card's one-row layout). */
  sizeClassName?: string;
}

/**
 * "+ Queue" / "✓ Queued": one tap toggles the queue, with no menu. Independent of the rating
 * (docs/design/218-rate-or-queue/spec.md §3–§4).
 */
export default function QueueButton({ title, inQueue, onToggle, sizeClassName }: QueueButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={inQueue}
      title={inQueue ? `Take ${title} off your queue` : `Add ${title} to your queue`}
      onClick={onToggle}
      className={
        sizeClassName
          ? `${heroButtonBase} ${inQueue ? heroSecondaryColors : heroPrimaryColors} ${sizeClassName}`
          : inQueue
            ? heroSecondaryButton
            : heroPrimaryButton
      }
    >
      {inQueue ? <CheckIcon /> : <PlusIcon />}
      <span>{inQueue ? "Queued" : "Queue"}</span>
    </button>
  );
}
