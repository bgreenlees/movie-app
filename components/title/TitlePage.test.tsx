import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Vitest has no "@/" alias, so map the component's imports by hand.
const nav = vi.hoisted(() => ({ pathname: "/movie/1" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ back: () => {} }), usePathname: () => nav.pathname }));
vi.mock("next/image", () => ({ default: (p: { src: string; alt: string; className?: string }) => <i data-src={p.src} data-alt={p.alt} className={p.className} /> }));
vi.mock("next/link", () => ({
  default: (p: { href: string; replace?: boolean; children: React.ReactNode; className?: string }) => (
    <a href={p.href} data-replace={p.replace ? "true" : undefined} className={p.className}>
      {p.children}
    </a>
  ),
}));
vi.mock("react-hot-toast", () => ({ default: Object.assign(() => {}, { error: () => {}, success: () => {}, dismiss: () => {} }) }));
vi.mock("@/lib/whereToWatch", () => import("../../lib/whereToWatch"));
vi.mock("@/lib/detailView", () => import("../../lib/detailView"));
vi.mock("@/lib/detailRating", () => import("../../lib/detailRating"));
vi.mock("@/lib/myEntries", () => import("../../lib/myEntries"));
vi.mock("@/lib/titleEvents", () => import("../../lib/titleEvents"));
vi.mock("@/components/detail/DetailShelves", () => import("../detail/DetailShelves"));
vi.mock("@/components/detail/NoteLine", () => import("../detail/NoteLine"));
vi.mock("@/components/detail/buttonStyles", () => import("../detail/buttonStyles"));
vi.mock("@/components/detail/useEntryActions", () => import("../detail/useEntryActions"));
vi.mock("@/components/ui/PosterActions", () => import("../ui/PosterActions"));
vi.mock("@/components/ui/ratingOptions", () => import("../ui/ratingOptions"));
vi.mock("@/components/ui/ShareButton", () => import("../ui/ShareButton"));
vi.mock("@/components/ui/TrailerBand", () => import("../ui/TrailerBand"));
vi.mock("@/components/movies/TrailerModal", () => ({ default: () => null }));
vi.mock("@/components/title/TitleTrailer", () => import("./TitleTrailer"));
vi.mock("@/components/title/WhereToWatch", () => import("./WhereToWatch"));
vi.mock("@/components/title/SeasonList", () => import("./SeasonList"));
vi.mock("@/components/title/TitleEntry", () => import("./TitleEntry"));
vi.mock("@/components/title/Sheet", () => import("./Sheet"));

import TitlePage from "./TitlePage";
import Sheet from "./Sheet";
import { buildWhereToWatch } from "../../lib/whereToWatch";
import type { TitlePageData } from "../../lib/titlePage";

function data(over: Partial<TitlePageData> = {}): TitlePageData {
  return {
    kind: "movie",
    id: 1,
    title: "Barbie",
    backdropUrl: "https://image.tmdb.org/t/p/w1280/b.jpg",
    posterUrl: "https://image.tmdb.org/t/p/w500/p.jpg",
    eyebrow: "Movie",
    meta: "2023 · 1h 54m",
    tagline: "She's everything.",
    overview: "Barbie and Ken…",
    credits: [{ label: "Director", value: "Greta Gerwig" }],
    where: buildWhereToWatch({ flatrate: [{ provider_id: 1899, provider_name: "HBO Max", logo_path: "/h.png" }] }, [1899], "Barbie"),
    cast: [],
    similar: [{ id: 2, title: "Oppenheimer", href: "/movie/2", posterPath: null, meta: "2023 · Movie" }],
    ...over,
  };
}

const render = (variant: "page" | "sheet", over: Partial<TitlePageData> = {}, isLoggedIn = true) =>
  renderToStaticMarkup(<TitlePage variant={variant} data={data(over)} isLoggedIn={isLoggedIn} hasServices />);

// The text column in reading order, as the visible strings appear in the markup.
function order(html: string, parts: string[]) {
  const at = parts.map((p) => html.indexOf(p));
  expect(at.every((i) => i >= 0), `missing one of ${parts.join(", ")}`).toBe(true);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
}

describe("TitlePage: one component, sheet or page (#245 spec §1)", () => {
  it("shows the same content in the same order both ways", () => {
    for (const variant of ["page", "sheet"] as const) {
      const html = render(variant);
      order(html, ['id="detail-title"', "Your rating for Barbie", "Watch on HBO Max", "She&#x27;s everything.", "Barbie and Ken", "Greta Gerwig", "Share"]);
      expect(html).toContain(`data-variant="${variant}"`);
    }
  });

  it("only the sheet swaps titles in place (More like this replaces the URL)", () => {
    expect(render("sheet")).toContain('href="/movie/2" data-replace="true"');
    expect(render("page")).not.toContain('data-replace="true"');
  });

  it("eyebrow is just Movie / TV series: the service lives in Where to watch", () => {
    const html = render("page");
    expect(html).toMatch(/>Movie<\/p>/);
    expect(html).not.toContain("· On ");
  });

  it("with a backdrop: the phone's 4:3 hero carries the 44px Trailer band; the poster is desktop-only", () => {
    const html = render("page");
    expect(html).toContain("aspect-[4/3]");
    expect(html).toMatch(/sm:w-56 lg:w-72 hidden sm:block/);
    expect(html).toContain('aria-label="Watch the trailer for Barbie"');
  });

  it("without a backdrop: the poster is the hero on the glow (Dirty Hands)", () => {
    const html = render("page", { backdropUrl: null });
    expect(html).not.toContain("aspect-[4/3]");
    expect(html).toContain("mx-auto w-[184px] sm:mx-0");
    expect(html).toContain("radial-gradient");
  });

  it("signed out: no strip, 'Sign in to add' in its place", () => {
    const html = render("page", {}, false);
    expect(html).not.toContain("Your rating for Barbie");
    expect(html).toContain("Sign in to add");
    expect(html).toContain("/login?callbackUrl=%2Fmovie%2F1");
  });

  it("while my lists load: the wide strip shows, disabled", () => {
    const html = render("sheet");
    expect(html).toContain("max-w-[480px]");
    expect(html).toContain('aria-disabled="true"');
  });

  it("TV: seasons, and no claim about which seasons stream", () => {
    const html = render("page", {
      kind: "tv",
      eyebrow: "TV series",
      seasons: [{ number: 1, name: "Season 1", episodeCount: 9, airDate: "2022-02-18" }],
      nextEpisode: { season: 3, episode: 1, name: "Hello", airDate: "2099-01-01" },
    });
    expect(html).toContain(">TV series<");
    expect(html).toContain("Season 1");
    expect(html).toContain("S03E01");
    expect(html).not.toMatch(/all seasons/i);
  });

  it("credits JustWatch when it shows provider data", () => {
    expect(render("page")).toContain("Streaming data from JustWatch");
    expect(render("page", { where: buildWhereToWatch(undefined, [], "Barbie") })).not.toContain("Streaming data from JustWatch");
  });
});

describe("Sheet frame", () => {
  it("is a labelled modal dialog with a 44px close button over the art", () => {
    nav.pathname = "/movie/1";
    const html = renderToStaticMarkup(
      <Sheet>
        <p>content</p>
      </Sheet>
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="detail-title"');
    expect(html).toContain('aria-label="Close"');
    expect(html).toContain("h-11 w-11");
    expect(html).toContain("bg-black/55 text-white");
    expect(html).toContain("rounded-t-sheet");
    expect(html).toContain("sm:rounded-sheet");
    expect(html).toContain("motion-reduce:transition-none");
  });

  it("hides once the URL has left the title (a link out of the sheet)", () => {
    nav.pathname = "/search";
    expect(renderToStaticMarkup(<Sheet>content</Sheet>)).toBe("");
    nav.pathname = "/movie/1";
  });
});
