/**
 * How many picks to show so the grid ends on a complete row. The grid is
 * `auto-fill` (lib/posterGrid.ts), so the column count depends on the screen:
 * the page measures it and asks for `cols × max(2, ceil(12 / cols))` titles,
 * i.e. at least two full rows and about a dozen cards.
 */
export const MIN_PICKS = 12;
export const MIN_ROWS = 2;
/** Columns assumed before the grid has been measured (a phone) */
export const DEFAULT_COLUMNS = 3;

export function picksForColumns(cols: number): number {
  const c = Number.isFinite(cols) ? Math.max(1, Math.floor(cols)) : DEFAULT_COLUMNS;
  return c * Math.max(MIN_ROWS, Math.ceil(MIN_PICKS / c));
}

/**
 * Column count from a computed `grid-template-columns` value, which browsers
 * resolve to one length per track ("150px 150px 150px"). Returns null when the
 * value isn't a track list (e.g. "none"), so the caller keeps its last count.
 */
export function countColumns(template: string | null | undefined): number | null {
  const tracks = (template ?? "").trim().split(/\s+/).filter((t) => /^-?[\d.]+(px|%|fr)?$/.test(t));
  return tracks.length > 0 ? tracks.length : null;
}
