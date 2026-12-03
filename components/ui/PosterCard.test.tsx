import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Vitest has no "@/" alias, so map the component's imports by hand. The detail
// modals fetch on open and are never open in a static render.
vi.mock("@/lib/posterCard", () => import("../../lib/posterCard"));
vi.mock("@/lib/tmdbImages", () => import("../../lib/tmdbImages"));
vi.mock("@/components/movies/MovieDetailModal", () => ({ default: () => null }));
vi.mock("@/components/tv/TVShowDetailModal", () => ({ default: () => null }));

import PosterCard from "./PosterCard";

const noop = () => {};

describe("PosterCard", () => {
  it("links the whole poster to the detail page", () => {
    const html = renderToStaticMarkup(
      <PosterCard id={693134} mediaType="movie" title="Dune: Part Two" posterPath={null} meta="2024 · Movie" onAdd={noop} />
    );
    expect(html).toContain('href="/movie/693134"');
    expect(html).toContain('aria-label="Dune: Part Two: details"');
    expect(html).toContain("2024 · Movie");
  });

  it("has one + action, which becomes ✓ when on a list", () => {
    const add = renderToStaticMarkup(
      <PosterCard id={1} mediaType="tv" title="Severance" posterPath={null} onAdd={noop} />
    );
    expect(add).toContain('aria-label="Add Severance to a list"');
    const added = renderToStaticMarkup(
      <PosterCard id={1} mediaType="tv" title="Severance" posterPath={null} onList onAdd={noop} />
    );
    expect(added).toContain('aria-label="On your list: Severance. Update"');
    expect(added).toContain('href="/tv/1"');
  });

  it("shows the play button only when there is a trailer handler", () => {
    const bare = renderToStaticMarkup(<PosterCard id={1} mediaType="movie" title="X" posterPath={null} onAdd={noop} />);
    expect(bare).not.toContain("Watch trailer");
    const withTrailer = renderToStaticMarkup(
      <PosterCard id={1} mediaType="tv" title="X" posterPath={null} onAdd={noop} onTrailer={noop} />
    );
    expect(withTrailer).toContain('aria-label="Watch trailer: X"');
  });

  it("styles + as white and ✓ as purple (purple only means on your list)", () => {
    const add = renderToStaticMarkup(<PosterCard id={1} mediaType="movie" title="X" posterPath={null} onAdd={noop} onTrailer={noop} />);
    const added = renderToStaticMarkup(<PosterCard id={1} mediaType="movie" title="X" posterPath={null} onAdd={noop} onTrailer={noop} onList />);
    expect(add).not.toContain("bg-accent");
    expect(added.match(/bg-accent text-white/g)).toHaveLength(1);
    expect(added).toContain("polyline");
    expect(add).toContain("line");
  });

  it("has no ⋯ menu", () => {
    const html = renderToStaticMarkup(
      <PosterCard id={1} mediaType="movie" title="X" posterPath={null} onAdd={noop} onTrailer={noop} />
    );
    expect(html).not.toContain("More for X");
    expect(html).not.toContain("aria-expanded");
  });

  it("makes every poster control a 44px tap area around a 32px circle", () => {
    const html = renderToStaticMarkup(
      <PosterCard id={1} mediaType="movie" title="X" posterPath={null} onAdd={noop} onTrailer={noop} />
    );
    expect(html.match(/h-8 w-8/g)).toHaveLength(2);
    expect(html.match(/before:-inset-1\.5/g)).toHaveLength(2);
  });

  it("renders the status chip and the progress bar when given", () => {
    const html = renderToStaticMarkup(
      <PosterCard
        id={1}
        mediaType="tv"
        title="The Bear"
        posterPath={null}
        meta="S3 · E2"
        statusChip="Watching"
        progress={0.3}
        onList
        onAdd={noop}
      />
    );
    expect(html).toContain(">Watching<");
    expect(html).toContain('aria-label="30% of season watched"');
    expect(html).toContain("width:30%");
  });

  it("shows a rating badge for a 1–3 rating, but not alongside a chip or for other values", () => {
    const badge = renderToStaticMarkup(<PosterCard id={1} mediaType="movie" title="X" posterPath={null} rating={3} onAdd={noop} />);
    expect(badge).toContain('aria-label="You rated it Love"');
    const withChip = renderToStaticMarkup(
      <PosterCard id={1} mediaType="movie" title="X" posterPath={null} rating={3} statusChip="Rewatch ♥" onAdd={noop} />
    );
    expect(withChip).not.toContain("You rated it");
    const none = renderToStaticMarkup(<PosterCard id={1} mediaType="movie" title="X" posterPath={null} rating={5} onAdd={noop} />);
    expect(none).not.toContain("You rated it");
  });
});
