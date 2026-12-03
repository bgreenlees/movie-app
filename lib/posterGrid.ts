/**
 * The one grid rule for poster lists (#237 spec §5): 2 columns on phones, so the rate and
 * Watchlist strip under each poster keeps usable tap targets, then as many ~150px columns as fit.
 * Lives here (not in PosterCard.tsx) so loading skeletons can share it without importing the card.
 */
export const POSTER_GRID_CLASS =
  "grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 sm:gap-4";
