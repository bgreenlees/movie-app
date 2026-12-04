// The title sheet intercepts /movie/[id] and /tv/[id] (app/(main)/@sheet, #245). Next.js decides
// interception from the Next-Url request header (the page you're on), and applies it before its
// own static routes. The middleware drops that header in two cases, so the link loads as a normal
// page instead of a sheet:
//   - /tv/watching and /tv/watchlist are pages, not title ids ("watching" isn't an id);
//   - from a full title page (outside the grid layout) there's no grid to show the sheet over, so
//     "More like this" opens the next title's full page.

const TITLE_PAGE = /^\/(?:movie|tv)\/\d+(?:\/|$|\?)/;

/** True when a navigation to `pathname` from `fromUrl` (the Next-Url header) mustn't open the sheet. */
export function blocksTitleSheet(pathname: string, fromUrl?: string | null): boolean {
  const match = /^\/(?:movie|tv)\/([^/]+)/.exec(pathname);
  if (!match) return false;
  if (!/^\d+$/.test(match[1])) return true;
  return !!fromUrl && TITLE_PAGE.test(fromUrl);
}
