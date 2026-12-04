import { describe, expect, it } from "vitest";
import { watchLink } from "./watchLinks";

const NAMES = [
  "Netflix", "Amazon Prime Video", "Apple TV", "Apple TV Store", "Disney Plus", "Hulu", "HBO Max", "Peacock", "Paramount+",
  "fuboTV", "YouTube TV", "Sling TV", "Starz", "MGM+", "AMC+", "Tubi TV", "Pluto TV", "Crunchyroll", "Amazon Video",
  "Google Play Movies", "YouTube", "Fandango At Home", "Microsoft Store", "The Roku Channel", "Something New",
  "Max Amazon Channel", "Starz Apple TV Channel", "AMC+ Roku Premium Channel",
];

describe("watchLink", () => {
  it("opens the service's own search for the title, URL-encoded", () => {
    expect(watchLink("Netflix", "Barbie")).toBe("https://www.netflix.com/search?q=Barbie");
    expect(watchLink("Amazon Prime Video", "Mad Max: Fury Road")).toBe("https://www.amazon.com/s?i=instant-video&k=Mad%20Max%3A%20Fury%20Road");
    expect(watchLink("Apple TV", "Spider-Man & Co")).toBe("https://tv.apple.com/search?term=Spider-Man%20%26%20Co");
    expect(watchLink("Paramount+", "A/B?c=d#e")).toBe("https://www.paramountplus.com/search/?q=A%2FB%3Fc%3Dd%23e");
  });

  it("matches Paramount+ however TMDB spells it", () => {
    expect(watchLink("Paramount Plus", "X")).toBe(watchLink("Paramount+", "X"));
  });

  it("maps add-on channels to the host app's search", () => {
    expect(watchLink("Max Amazon Channel", "Barbie")).toBe(watchLink("Amazon Prime Video", "Barbie"));
    expect(watchLink("Starz Apple TV Channel", "Barbie")).toBe("https://tv.apple.com/search?term=Barbie");
    expect(watchLink("AMC+ Roku Premium Channel", "Barbie")).toBe("https://app.roku.com/search/Barbie");
  });

  it("returns no link for an unknown service or a channel with an unknown host", () => {
    expect(watchLink("Something New", "Barbie")).toBeNull();
    expect(watchLink("Disney Plus", "Barbie")).toBeNull();
    expect(watchLink("Foo Mystery Channel", "Barbie")).toBeNull();
  });

  it("never points at themoviedb.org or justwatch.com, and is always https", () => {
    for (const name of NAMES) {
      const url = watchLink(name, "Barbie");
      if (url) {
        expect(url).toMatch(/^https:\/\//);
        expect(url).not.toMatch(/themoviedb\.org|justwatch\.com/i);
      }
    }
  });
});
