import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Vitest has no "@/" alias, so map the component's imports by hand.
vi.mock("@/lib/detailRating", () => import("../../lib/detailRating"));
vi.mock("@/components/detail/DetailRating", () => import("./DetailRating"));
vi.mock("@/components/detail/NoteLine", () => import("./NoteLine"));
vi.mock("@/components/detail/QueueButton", () => import("./QueueButton"));
vi.mock("@/components/detail/buttonStyles", () => import("./buttonStyles"));
vi.mock("@/components/detail/icons", () => import("./icons"));
vi.mock("@/components/detail/useEntryActions", () => import("./useEntryActions"));
vi.mock("@/components/ui/TrailerButton", () => ({ default: () => <button>Trailer</button> }));
vi.mock("react-hot-toast", () => ({ default: Object.assign(() => {}, { error: () => {}, dismiss: () => {} }) }));

import CardActions from "./CardActions";
import QueueButton from "./QueueButton";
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

describe("QueueButton", () => {
  it("reads + Queue when off and ✓ Queued when on, with aria-pressed", () => {
    const off = renderToStaticMarkup(<QueueButton title="Heat" inQueue={false} onToggle={noop} />);
    expect(off).toContain('aria-pressed="false"');
    expect(off).toContain(">Queue<");
    const on = renderToStaticMarkup(<QueueButton title="Heat" inQueue onToggle={noop} />);
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain(">Queued<");
  });
});

describe("CardActions", () => {
  it("shows thumbs, + Queue, Add a note and Not for me for an unlisted title", () => {
    const html = card(null);
    expect(html).toContain('aria-label="Your rating for Heat"');
    expect(html).toContain(">Queue<");
    expect(html).toContain("Add a note");
    expect(html).toContain("Not for me");
    expect(html).not.toContain('aria-pressed="true"');
  });

  it("keeps the queue and the rating independent: rated and queued shows both", () => {
    const html = card(entry({ inQueue: true, seen: true, rating: 3 }));
    expect(html).toContain(">Queued<");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2); // ♥ and Queued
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
