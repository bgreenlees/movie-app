import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Vitest has no "@/" alias, so map the component's imports by hand.
vi.mock("@/lib/detailRating", () => import("../../lib/detailRating"));
vi.mock("@/components/detail/DetailRating", () => import("./DetailRating"));
vi.mock("@/components/detail/NoteLine", () => import("./NoteLine"));
vi.mock("@/components/detail/WatchlistButton", () => import("./WatchlistButton"));
vi.mock("@/components/ui/ratingOptions", () => import("../ui/ratingOptions"));
vi.mock("@/components/detail/buttonStyles", () => import("./buttonStyles"));
vi.mock("@/components/detail/useEntryActions", () => import("./useEntryActions"));
vi.mock("@/components/ui/TrailerButton", () => ({ default: () => <button>Trailer</button> }));
vi.mock("react-hot-toast", () => ({ default: Object.assign(() => {}, { error: () => {}, dismiss: () => {} }) }));

import CardActions from "./CardActions";
import WatchlistButton from "./WatchlistButton";
import type { CardEntry } from "../../lib/detailRating";

const noop = () => {};

function entry(over: Partial<CardEntry> = {}): CardEntry {
  return { id: "e1", rating: null, inQueue: false, seen: false, notForMe: false, watching: false, review: null, ...over };
}

function card(initial: CardEntry | null) {
  return renderToStaticMarkup(
    <CardActions kind="movie" titleId={1} title="Heat" initial={initial} onSaved={noop} onClose={noop} />
  );
}

describe("WatchlistButton", () => {
  it("reads + Watchlist when off and ✓ On watchlist (solid purple) when on, with aria-pressed", () => {
    const off = renderToStaticMarkup(<WatchlistButton title="Heat" inQueue={false} onToggle={noop} />);
    expect(off).toContain('aria-pressed="false"');
    expect(off).toContain(">Watchlist<");
    expect(off).toContain('aria-label="Add Heat to your watchlist"');
    expect(off).not.toContain("bg-accent");
    const on = renderToStaticMarkup(<WatchlistButton title="Heat" inQueue onToggle={noop} />);
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain(">On watchlist<");
    expect(on).toContain('aria-label="Remove Heat from your watchlist"');
    expect(on).toContain("bg-accent text-white");
  });
});

describe("CardActions", () => {
  it("shows thumbs, + Watchlist, Trailer, Add a note and Not for me for an unlisted title", () => {
    const html = card(null);
    expect(html).toContain('aria-label="Your rating for Heat"');
    expect(html).toContain(">Watchlist<");
    expect(html).toContain("Add a note");
    expect(html).toContain("Not for me");
    expect(html).not.toContain('aria-pressed="true"');
  });

  it("keeps the watchlist and the rating independent: rated and on the watchlist shows both", () => {
    const html = card(entry({ inQueue: true, seen: true, rating: 3 }));
    expect(html).toContain(">On watchlist<");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2); // ♥ and On watchlist
  });

  it("puts rate, then Watchlist, then Trailer, in that order (as on the poster and detail page)", () => {
    const html = card(null);
    const rate = html.indexOf("Your rating for Heat");
    const watchlist = html.indexOf(">Watchlist<");
    const trailer = html.indexOf(">Trailer<");
    expect(rate).toBeGreaterThan(-1);
    expect(rate).toBeLessThan(watchlist);
    expect(watchlist).toBeLessThan(trailer);
  });

  it("hides Not for me once the title is rated", () => {
    expect(card(entry({ seen: true, rating: 2 }))).not.toContain("Not for me");
  });

  it("offers Show again on a title that's hidden", () => {
    const html = card(entry({ notForMe: true }));
    expect(html).toContain("Hidden from your picks");
    expect(html).toContain("Show again");
  });

  it("shows a saved note with an Edit affordance", () => {
    const html = card(entry({ inQueue: true, review: "Sam says it's great" }));
    expect(html).toContain("Sam says it&#x27;s great");
    expect(html).toContain('aria-label="Edit your note on Heat"');
  });
});
