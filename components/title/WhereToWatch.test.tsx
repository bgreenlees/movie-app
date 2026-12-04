import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Vitest has no "@/" alias, so map the component's imports by hand.
vi.mock("@/lib/whereToWatch", () => import("../../lib/whereToWatch"));
vi.mock("next/image", () => ({ default: (p: { src: string; alt: string }) => <i data-src={p.src} data-alt={p.alt} /> }));
vi.mock("next/link", () => ({ default: (p: { href: string; children: React.ReactNode; className?: string }) => <a href={p.href} className={p.className}>{p.children}</a> }));

import WhereToWatch from "./WhereToWatch";
import { buildWhereToWatch } from "../../lib/whereToWatch";

const p = (id: number, name: string) => ({ provider_id: id, provider_name: name, logo_path: `/${id}.png` });
const LINK = "https://www.themoviedb.org/movie/1/watch?locale=US";

function render(us: Parameters<typeof buildWhereToWatch>[0], mine: number[], opts: { isLoggedIn?: boolean; hasServices?: boolean } = {}) {
  return renderToStaticMarkup(
    <WhereToWatch
      where={buildWhereToWatch(us, mine, "Barbie")}
      title="Barbie"
      isLoggedIn={opts.isLoggedIn ?? true}
      hasServices={opts.hasServices ?? mine.length > 0}
      selfHref="/movie/1"
    />
  );
}

describe("a service with no working link (#254)", () => {
  it("is a plain label, not a link", () => {
    const html = render({ flatrate: [p(1899, "HBO Max")], link: LINK }, [1899]);
    expect(html).toContain("On HBO Max");
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("themoviedb.org");
  });
});

describe("Where to watch states (#245 spec §3)", () => {
  it("on one of mine: a Watch on button that opens in a new tab and says so", () => {
    const html = render({ flatrate: [p(8, "Netflix"), p(363, "TNT")], buy: [p(2, "Apple TV Store")], link: LINK }, [8]);
    expect(html).toContain("Watch on Netflix");
    expect(html).toContain('href="https://www.netflix.com/search?q=Barbie"');
    expect(html).not.toContain("themoviedb.org");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('aria-label="Watch Barbie on Netflix (opens in a new tab)"');
    // Others and rent/buy start collapsed
    expect(html).toContain("Also on TNT");
    expect(html).toContain("Buy on Apple TV Store");
    expect(html).toMatch(/aria-expanded="false"/);
    expect(html).toContain("hidden");
    // Logos are decorative: the name is in the text
    expect(html).toContain('data-alt=""');
    // Nothing here is purple
    expect(html).not.toMatch(/accent/);
  });

  it("on several of mine: two buttons", () => {
    const html = render({ flatrate: [p(8, "Netflix"), p(9, "Amazon Prime Video")] }, [8, 9]);
    expect(html.match(/Watch on /g)).toHaveLength(2);
  });

  it("streaming, none of mine: says so, then quiet chips", () => {
    const html = render({ flatrate: [p(526, "AMC+")] }, [8]);
    expect(html).toContain("Not on your services. Streaming on:");
    expect(html).not.toContain("Watch on ");
    expect(html).toContain("AMC+");
    expect(html).not.toContain("Add your services");
  });

  it("no services saved: 'Add your services' links to the profile", () => {
    const html = render({ flatrate: [p(526, "AMC+")] }, [], { hasServices: false });
    expect(html).toContain("Streaming on:");
    expect(html).not.toContain("Not on your services");
    expect(html).toContain('href="/profile"');
    expect(html).toContain("Add your services");
  });

  it("signed out: asks to sign in to see my services first, coming back here", () => {
    const html = render({ flatrate: [p(1899, "HBO Max")] }, [], { isLoggedIn: false, hasServices: false });
    expect(html).toContain("Sign in to see your services first");
    expect(html).toContain('href="/login?callbackUrl=%2Fmovie%2F1"');
  });

  it("not streaming: rent or buy only", () => {
    const html = render({ buy: [p(2, "Apple TV Store"), p(3, "Google Play Movies")] }, [8]);
    expect(html).toContain("Not streaming right now.");
    expect(html).toContain("Buy on Apple TV Store and Google Play Movies");
  });

  it("nothing anywhere", () => {
    expect(render(undefined, [8])).toContain("Not available to stream, rent or buy in the US yet.");
  });

  it("credits JustWatch at the end of an opened list", () => {
    const html = render({ flatrate: [p(1899, "HBO Max"), p(363, "TNT")] }, [1899]);
    expect(html).toContain("Streaming data from JustWatch");
  });
});
