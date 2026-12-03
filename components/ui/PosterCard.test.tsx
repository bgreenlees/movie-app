import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Vitest has no "@/" alias, so map the component's imports by hand. The detail
// modals fetch on open and are never open in a static render.
vi.mock("@/lib/posterCard", () => import("../../lib/posterCard"));
vi.mock("@/lib/tmdbImages", () => import("../../lib/tmdbImages"));
vi.mock("@/lib/detailRating", () => import("../../lib/detailRating"));
vi.mock("@/components/ui/PosterActions", () => import("./PosterActions"));
vi.mock("@/components/ui/ratingOptions", () => import("./ratingOptions"));
vi.mock("@/components/detail/useEntryActions", () => import("../detail/useEntryActions"));
vi.mock("@/components/movies/MovieDetailModal", () => ({ default: () => null }));
vi.mock("@/components/tv/TVShowDetailModal", () => ({ default: () => null }));
vi.mock("react-hot-toast", () => ({ default: Object.assign(() => {}, { error: () => {}, dismiss: () => {} }) }));

import PosterCard from "./PosterCard";
import { PosterStrip, entryKey } from "./PosterActions";
import type { CardEntry } from "../../lib/detailRating";

const noop = () => {};

function entry(over: Partial<CardEntry> = {}): CardEntry {
  return { id: "e1", rating: null, inQueue: false, seen: false, notForMe: false, watching: false, review: null, ...over };
}

function poster(e: CardEntry | null | undefined, extra: { onTrailer?: () => void } = {}) {
  return renderToStaticMarkup(
    <PosterCard id={7} mediaType="movie" title="Heat" posterPath={null} meta="1995 · Movie" entry={e} {...extra} />
  );
}

/** The pressed buttons' labels, in order. */
function pressed(html: string): string[] {
  return [...html.matchAll(/<button[^>]*aria-pressed="true"[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]);
}

describe("PosterCard", () => {
  it("links the poster and the title to the detail page; only the poster link is in the tab order", () => {
    const html = poster(null);
    expect(html.match(/href="\/movie\/7"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Heat: details"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain("1995 · Movie");
  });

  it("has no corner controls or rating badge on the poster", () => {
    const html = poster(entry({ rating: 3, seen: true, inQueue: true }), { onTrailer: noop });
    expect(html).not.toContain("You rated it");
    expect(html).not.toContain("to a list");
    expect(html).not.toContain("h-8 w-8");
  });

  it("shows the trailer band only when there is a trailer, labelled and dimmed to 80% white", () => {
    expect(poster(null)).not.toContain("Watch the trailer");
    const html = poster(null, { onTrailer: noop });
    expect(html).toContain('aria-label="Watch the trailer for Heat"');
    expect(html).toContain(">Trailer</button>");
    expect(html).toContain("text-white/80");
    expect(html).toContain("h-9");
  });

  it("renders the status chip with the rating icon, and the progress bar", () => {
    const html = renderToStaticMarkup(
      <PosterCard id={1} mediaType="tv" title="The Bear" posterPath={null} statusChip="Rewatch" chipRating={3} progress={0.3} entry={null} />
    );
    expect(html).toContain("Rewatch");
    expect(html).toContain('aria-label="Love"');
    expect(html).toContain('aria-label="30% of season watched"');
    expect(html).toContain("width:30%");
  });
});

describe("Poster strip states (spec §3)", () => {
  it("resting: four outlined icons, nothing pressed, no colour", () => {
    const html = poster(null);
    expect(html).toContain('aria-label="Your rating for Heat"');
    expect(html).toContain('aria-label="Add Heat to your watchlist"');
    expect(pressed(html)).toEqual([]);
    expect(html).not.toContain('fill="currentColor"');
    expect(html).not.toMatch(/text-(like|love)|bg-accent/);
  });

  it("liked: the thumb fills blue", () => {
    const html = poster(entry({ rating: 2, seen: true }));
    expect(pressed(html)).toEqual(["Like"]);
    expect(html).toContain("text-like");
    expect(html.match(/fill="currentColor"/g)).toHaveLength(1);
  });

  it("loved: the heart fills red", () => {
    const html = poster(entry({ rating: 3, seen: true }));
    expect(pressed(html)).toEqual(["Love"]);
    expect(html).toContain("text-love");
  });

  it("didn't like: the thumb fills in the text colour, no hue", () => {
    const html = poster(entry({ rating: 1, seen: true }));
    expect(pressed(html)).toEqual(["Didn&#x27;t like"]); // as React escapes it in the HTML
    expect(html).not.toMatch(/text-(like|love)/);
  });

  it("on watchlist: a solid purple cell with a check", () => {
    const html = poster(entry({ inQueue: true }));
    expect(pressed(html)).toEqual(["Remove Heat from your watchlist"]);
    expect(html).toContain("bg-accent text-white");
    expect(html).toContain("lucide-check");
  });

  it("liked + on watchlist: both, independently", () => {
    const html = poster(entry({ rating: 2, seen: true, inQueue: true }));
    expect(pressed(html)).toEqual(["Like", "Remove Heat from your watchlist"]);
    expect(html).toContain("text-like");
    expect(html).toContain("bg-accent text-white");
  });

  it("while my lists load: nothing selected and every button aria-disabled", () => {
    const html = poster(undefined);
    expect(pressed(html)).toEqual([]);
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(4);
    expect(html).toContain("opacity-60");
  });

  it("uses 44px-tall cells, an inset focus ring and touch-action: manipulation", () => {
    const html = renderToStaticMarkup(<PosterStrip title="Heat" rating={null} inQueue={false} />);
    expect(html).toContain("h-11 grid-cols-4");
    expect(html).toContain("touch-manipulation");
    expect(html).toContain("focus-visible:-outline-offset-[3px]");
  });
});

describe("entryKey", () => {
  it("changes when the page's copy of the rating or watchlist changes, so the strip picks it up", () => {
    expect(entryKey(undefined)).toBe("loading");
    expect(entryKey(null)).toBe("none");
    expect(entryKey(entry({ rating: 2 }))).not.toBe(entryKey(entry({ rating: 3 })));
    expect(entryKey(entry())).not.toBe(entryKey(entry({ inQueue: true })));
    expect(entryKey(entry({ review: "a" }))).toBe(entryKey(entry({ review: "b" })));
  });
});
