"use client";

import { Play } from "lucide-react";

interface TrailerBandProps {
  title: string;
  onClick: () => void;
  /** "grid": 36px on grid posters; "hero": 44px across a title-page backdrop or poster. */
  size?: "grid" | "hero";
}

/**
 * The Trailer band along the bottom of an image (#237 spec §5 option 1a, style guide rule 19).
 * A sibling of the image link, never inside it. The scrim and label are fixed black/white because
 * they sit on the art, in either theme; the label is 80% white (≥ 5.3:1 on pure-white art).
 */
export default function TrailerBand({ title, onClick, size = "grid" }: TrailerBandProps) {
  const hero = size === "hero";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Watch the trailer for ${title}`}
      className={`absolute inset-x-0 bottom-0 z-[1] inline-flex cursor-pointer items-center justify-center gap-1.5 border-t border-white/20 font-bold text-white/80 transition-colors duration-150 hover:text-white motion-reduce:transition-none before:pointer-events-none before:absolute before:inset-x-0 before:bottom-0 before:-z-[1] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white ${
        hero
          ? "h-11 text-[15px] before:h-[88px] before:bg-[linear-gradient(to_top,rgb(0_0_0/0.72)_0,rgb(0_0_0/0.66)_44px,transparent_88px)]"
          : "h-9 text-[13px] before:h-[72px] before:bg-[linear-gradient(to_top,rgb(0_0_0/0.72)_0,rgb(0_0_0/0.66)_36px,transparent_72px)]"
      }`}
    >
      <Play size={hero ? 16 : 14} strokeWidth={2} aria-hidden="true" />
      Trailer
    </button>
  );
}
