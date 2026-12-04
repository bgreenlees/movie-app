// The title page tells the grid behind it when it saved a change to my lists, so the poster's
// strip and the page's counts catch up while the sheet is still open (#245 spec §1).
import type { RateKind } from "./detailRating";

export const TITLE_SAVED_EVENT = "wun:title-saved";

export interface TitleSavedDetail {
  kind: RateKind;
  titleId: number;
}

export function announceTitleSaved(detail: TitleSavedDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<TitleSavedDetail>(TITLE_SAVED_EVENT, { detail }));
}

/** Calls `handler` for each save of this title. Returns the unsubscribe function. */
export function onTitleSaved(kind: RateKind, titleId: number, handler: () => void): () => void {
  const listener = (e: Event) => {
    const d = (e as CustomEvent<TitleSavedDetail>).detail;
    if (d?.kind === kind && d.titleId === titleId) handler();
  };
  window.addEventListener(TITLE_SAVED_EVENT, listener);
  return () => window.removeEventListener(TITLE_SAVED_EVENT, listener);
}
