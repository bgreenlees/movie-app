import { describe, expect, it } from "vitest";
import { justWatchSearchUrl, safeJustWatchUrl, SERVICE_SEARCH_URLS, watchLink } from "./watchLinks";

const JW = "https://www.themoviedb.org/movie/346698-barbie/watch?locale=US";

describe("watchLink", () => {
  it("opens the service's own search for the title, URL-encoded", () => {
    expect(watchLink(8, "Barbie", JW)).toBe("https://www.netflix.com/search?q=Barbie");
    expect(watchLink(9, "Mad Max: Fury Road", JW)).toBe("https://www.amazon.com/s?i=instant-video&k=Mad%20Max%3A%20Fury%20Road");
    expect(watchLink(350, "Spider-Man & Co", JW)).toBe("https://tv.apple.com/search?term=Spider-Man%20%26%20Co");
  });

  it("falls back to TMDB's JustWatch page for a service not in the map", () => {
    expect(watchLink(257, "Barbie", JW)).toBe(JW); // fuboTV
  });

  it("sends services whose search link didn't work to the JustWatch page (checked 2026-12-04)", () => {
    for (const id of [337, 15, 1899, 384, 386, 387]) expect(watchLink(id, "Barbie", JW)).toBe(JW); // Disney+, Hulu, HBO Max, Peacock
  });

  it("falls back to a JustWatch search when TMDB sent no watch page", () => {
    expect(watchLink(257, "Dirty Hands", undefined)).toBe("https://www.justwatch.com/us/search?q=Dirty%20Hands");
  });

  it("sends every service to the JustWatch page in justwatch mode (the one-line switch)", () => {
    expect(watchLink(8, "Barbie", JW, "justwatch")).toBe(JW);
    expect(watchLink(8, "Barbie", null, "justwatch")).toBe(justWatchSearchUrl("Barbie"));
  });

  it("only maps https URLs", () => {
    for (const url of Object.values(SERVICE_SEARCH_URLS)) expect(url).toMatch(/^https:\/\//);
  });
});

describe("safeJustWatchUrl", () => {
  it("keeps https links to TMDB or JustWatch", () => {
    expect(safeJustWatchUrl(JW)).toBe(JW);
    expect(safeJustWatchUrl("https://www.justwatch.com/us/movie/barbie")).toBe("https://www.justwatch.com/us/movie/barbie");
  });

  it("drops anything else", () => {
    expect(safeJustWatchUrl("javascript:alert(1)")).toBeNull();
    expect(safeJustWatchUrl("http://www.themoviedb.org/movie/1/watch")).toBeNull();
    expect(safeJustWatchUrl("https://evil.example/watch")).toBeNull();
    expect(safeJustWatchUrl("https://www.themoviedb.org.evil.example/x")).toBeNull();
    expect(safeJustWatchUrl("not a url")).toBeNull();
    expect(safeJustWatchUrl(null)).toBeNull();
  });
});
