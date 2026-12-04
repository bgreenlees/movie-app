// Where a "Watch on {service}" button goes (#245, spec §3 "Where the buttons go").
//
// TMDB gives no link to a title on a service, only one JustWatch-powered watch page per title
// (`results.US.link`). So a button opens the service's own search for the title (on phones this
// usually opens the service's app), and any service not in the map below falls back to that page.
//
// The owner isn't sure about the service searches yet. To send every button to the JustWatch
// page instead, change WATCH_LINK_MODE to "justwatch". Nothing else needs to change.

export type WatchLinkMode = "service-search" | "justwatch";

export const WATCH_LINK_MODE: WatchLinkMode = "service-search";

/**
 * Each service's search page, keyed by canonical TMDB provider ID (see lib/providers.ts). The
 * title is appended URL-encoded. Only services whose search link was checked in a browser and lands
 * on a search for the title (Netflix and Paramount+ ask you to sign in first, then search). Checked
 * on 2026-12-04 and dropped, so they use the JustWatch page: Disney+ (404), Hulu (drops the query),
 * HBO Max (403/404), Peacock (404).
 */
export const SERVICE_SEARCH_URLS: Record<number, string> = {
  8: "https://www.netflix.com/search?q=", // Netflix
  9: "https://www.amazon.com/s?i=instant-video&k=", // Amazon Prime Video
  119: "https://www.amazon.com/s?i=instant-video&k=", // Amazon Prime Video (older ID)
  350: "https://tv.apple.com/search?term=", // Apple TV
  2303: "https://www.paramountplus.com/search/?q=", // Paramount+
};

const FALLBACK_HOSTS = new Set(["www.themoviedb.org", "themoviedb.org", "www.justwatch.com", "justwatch.com"]);

/**
 * TMDB's watch page for the title, if it's a plain https link to TMDB or JustWatch. The value
 * comes from an outside API, so anything else (another host, javascript:) is dropped.
 */
export function safeJustWatchUrl(link: string | null | undefined): string | null {
  if (!link) return null;
  try {
    const url = new URL(link);
    return url.protocol === "https:" && FALLBACK_HOSTS.has(url.hostname) ? url.toString() : null;
  } catch {
    return null;
  }
}

/** JustWatch's own search, for when TMDB sent no watch page. */
export function justWatchSearchUrl(title: string): string {
  return `https://www.justwatch.com/us/search?q=${encodeURIComponent(title)}`;
}

/**
 * The link for one provider: its search for the title when we know it (and the mode allows),
 * otherwise TMDB's JustWatch page, otherwise a JustWatch search. Always an https URL.
 */
export function watchLink(
  providerId: number,
  title: string,
  justWatchLink: string | null | undefined,
  mode: WatchLinkMode = WATCH_LINK_MODE
): string {
  const search = SERVICE_SEARCH_URLS[providerId];
  if (mode === "service-search" && search) return `${search}${encodeURIComponent(title)}`;
  return safeJustWatchUrl(justWatchLink) ?? justWatchSearchUrl(title);
}
