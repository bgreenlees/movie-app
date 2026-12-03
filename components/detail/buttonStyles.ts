// Shared button classes for the detail-page hero (Cinema dark: 44px tall, rounded-control).
/** Shape and type without padding or colours, for layouts that size buttons themselves. */
export const heroButtonBase =
  "inline-flex items-center justify-center gap-2 h-11 rounded-control text-[15px] font-bold leading-none transition-colors duration-150 disabled:opacity-60";

export const heroPrimaryColors = "bg-accent text-white hover:bg-accent-hover";
export const heroSecondaryColors = "border border-border bg-surface-2 text-text hover:bg-surface";

/** Solid purple: "✓ On watchlist" and "Sign in to add". */
export const heroPrimaryButton = `${heroButtonBase} px-5 ${heroPrimaryColors}`;

/** Secondary actions (Trailer, Share) and "+ Watchlist". */
export const heroSecondaryButton = `${heroButtonBase} px-[18px] ${heroSecondaryColors}`;
