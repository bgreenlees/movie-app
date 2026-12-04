// Where a "Watch on {service}" button goes (#254).
//
// A button opens the service itself, on a search for the title (on phones an https link usually
// opens the app if it's installed). We never send people to TMDB or JustWatch. A service we have
// no working link for is shown as a plain label, not a link.
//
// Every URL below was opened in a real browser on 2026-12-04 with the title "Barbie" (results are
// listed in the PR for #254). Services that 404, block the request, or ignore the search term
// (Disney+, Hulu, HBO Max, fuboTV, YouTube TV, Sling, AMC+, Pluto TV, Starz, MGM+, Crunchyroll,
// Microsoft, Fandango at Home) are deliberately left out, so they render as plain labels.

/** Search URL per service, keyed by a normalised service name. The title is appended URL-encoded. */
const SEARCH_URLS: Record<string, string> = {
  netflix: "https://www.netflix.com/search?q=", // asks you to sign in, then searches
  amazonprimevideo: "https://www.amazon.com/s?i=instant-video&k=",
  primevideo: "https://www.amazon.com/s?i=instant-video&k=",
  amazonvideo: "https://www.amazon.com/s?i=instant-video&k=",
  appletv: "https://tv.apple.com/search?term=",
  appletvplus: "https://tv.apple.com/search?term=",
  appletvstore: "https://tv.apple.com/search?term=",
  peacock: "https://www.peacocktv.com/watch/search?q=", // asks you to sign in, then searches
  peacockpremium: "https://www.peacocktv.com/watch/search?q=",
  paramountplus: "https://www.paramountplus.com/search/?q=",
  tubi: "https://tubitv.com/search/",
  tubitv: "https://tubitv.com/search/",
  googleplaymovies: "https://play.google.com/store/search?c=movies&q=",
  youtube: "https://www.youtube.com/results?search_query=",
  roku: "https://app.roku.com/search/",
  therokuchannel: "https://app.roku.com/search/",
};

// Add-on channels open the app that sells them.
const CHANNEL_HOSTS: Array<[RegExp, string]> = [
  [/\bamazon\b/i, "amazonprimevideo"],
  [/\bapple\s*tv\b/i, "appletv"],
  [/\broku\b/i, "roku"],
];

/** "Paramount+" and "Paramount Plus" both become "paramountplus". */
function key(name: string): string {
  return name.toLowerCase().replace(/\s*\+/g, "plus").replace(/[^a-z0-9]+/g, "");
}

/**
 * The service's own search page for the title, or null when we have no link that works (the
 * caller then shows a plain label). Add-on channels ("HBO Max Amazon Channel") open the host app.
 */
export function watchLink(name: string, title: string): string | null {
  const trimmed = name.trim();
  let search = SEARCH_URLS[key(trimmed)];
  if (!search && /\bchannel$/i.test(trimmed)) {
    const host = CHANNEL_HOSTS.find(([re]) => re.test(trimmed));
    if (host) search = SEARCH_URLS[host[1]];
  }
  return search ? `${search}${encodeURIComponent(title)}` : null;
}
