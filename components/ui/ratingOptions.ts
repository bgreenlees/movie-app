import { Heart, ThumbsDown, ThumbsUp } from "lucide-react";

/**
 * The 1–3 rating, one icon family everywhere (poster strip, card, detail page; #237 spec §2–§3).
 * At rest each icon is an outline in `text-muted`; selected, it fills with its colour: no hue for
 * "didn't like", blue for like, red for love.
 */
export const RATING_OPTIONS = [
  { value: 1, label: "Didn't like", Icon: ThumbsDown, on: "text-text" },
  { value: 2, label: "Like", Icon: ThumbsUp, on: "text-like" },
  { value: 3, label: "Love", Icon: Heart, on: "text-love" },
] as const;
