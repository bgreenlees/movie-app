import { deflateSync } from "node:zlib";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { newTestEmail, signIn } from "./helpers";

// Visual tests (issue #259): lock in the look approved in docs/design/style-guide.md (poster grid with
// its strip, the divider, the title page as a sheet and a page, Where to watch). A change that moves
// a pixel fails here; an intended change updates the snapshots on purpose (docs/factory.md).
//
// Stable by construction: titles come from the fake TMDB (e2e/tmdb-stub.mjs), posters and logos are
// solid colours (no network), animations are off, and the parts that vary per run (the nav with the
// signed-in address, toasts, dates) are masked or hidden.
//
// Baselines are rendered on Linux (the CI image), because fonts and anti-aliasing differ per OS, so
// the tests skip elsewhere.

test.skip(process.platform !== "linux" && !process.env.VISUAL_ANY_OS, "Visual baselines are Linux-only (see docs/factory.md)");

const MOVIE_BASE = 990000;
// A search, not the default Discover feed: Discover shuffles its titles, search ranks by popularity,
// so "Stub Movie 1" is always first.
const GRID = "/search?q=Stub%20Movie";
const SIZES = [
  { name: "390", width: 390, height: 1400 },
  { name: "1280", width: 1280, height: 900 },
] as const;

/** A solid-colour PNG, so every poster is a flat block of a known colour. */
function solidPng(r: number, g: number, b: number, size = 8): Buffer {
  const crc = (buf: Buffer) => {
    let c = ~0;
    for (const byte of buf) {
      c ^= byte;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: size }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Every image the app asks for (posters, logos) becomes a solid colour picked from its URL. */
async function stubImages(page: Page) {
  await page.route("**/_next/image**", (route) => {
    const url = decodeURIComponent(new URL(route.request().url()).searchParams.get("url") ?? "");
    let hash = 0;
    for (const ch of url) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    // Mid-tone colours, spread by hash; the same URL is always the same colour.
    const png = solidPng(60 + (hash % 120), 60 + ((hash >> 8) % 120), 60 + ((hash >> 16) % 120));
    return route.fulfill({ status: 200, contentType: "image/png", body: png });
  });
}

/** Theme is read from localStorage before paint (lib/themeScript.ts). */
async function setTheme(page: Page, theme: "dark" | "light") {
  await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
}

/** Things that change per run or per moment: toasts, carets, the nav (it shows the signed-in address). */
async function steady(page: Page) {
  await page.addStyleTag({
    content: `[role="status"], [role="alert"], nextjs-portal { display: none !important; } * { caret-color: transparent !important; }`,
  });
}

async function openVisualUser(page: Page, label: string, theme: "dark" | "light", width: number, height: number) {
  await setTheme(page, theme);
  await page.setViewportSize({ width, height });
  await signIn(page, newTestEmail(label));
  // signIn aborts image requests; routes added later win, so ours (solid colours) replaces that.
  await stubImages(page);
}

// The nav shows the signed-in address, and the stub's release dates are "N days ago", so the year
// changes on 1 January: both are masked.
const nav = (page: Page): Locator => page.locator("header, nav");
const years = (scope: Page | Locator): Locator => scope.getByText(/^\d{4}\b/);

const shot = (page: Page, name: string, extra: { fullPage?: boolean; clip?: { x: number; y: number; width: number; height: number } } = {}) =>
  expect(page).toHaveScreenshot(name, {
    animations: "disabled",
    mask: [nav(page), years(page)],
    maskColor: "#808080",
    ...extra,
  });

/** Rates and adds titles so the first posters show every strip state. */
async function setStates(page: Page) {
  const click = async (n: number, name: string) => {
    const title = `Stub Movie ${n}`;
    const group = page.getByRole("group", { name: `Your rating for ${title}`, exact: true });
    await group.getByRole("button", { name, exact: true }).click();
    await expect(group.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
  };
  // 1 resting, 2 didn't like, 3 like, 4 love, 5 on watchlist
  await click(2, "Didn't like");
  await click(3, "Like");
  await click(4, "Love");
  const add = page.getByRole("button", { name: "Add Stub Movie 5 to your watchlist", exact: true });
  await add.click();
  await expect(page.getByRole("button", { name: "Remove Stub Movie 5 from your watchlist", exact: true })).toHaveAttribute("aria-pressed", "true");
}

for (const theme of ["dark", "light"] as const) {
  for (const size of SIZES) {
    test(`poster grid, strip states and divider: ${size.name}px ${theme}`, async ({ page }) => {
      await openVisualUser(page, `grid-${theme}-${size.name}`, theme, size.width, size.height);
      await page.goto(GRID);
      await expect(page.getByRole("button", { name: /^Add Stub Movie 1 to your watchlist$/ })).toBeVisible();
      await setStates(page);
      await steady(page);
      await page.mouse.move(0, 0);
      await page.evaluate(() => window.scrollTo(0, 0));
      // The first screen of the grid: strips resting, disliked, liked, loved, on watchlist
      await shot(page, `grid-${size.name}-${theme}.png`);
    });
  }
}

for (const size of SIZES) {
  test(`title page: full page and sheet over the grid, ${size.name}px dark`, async ({ page }) => {
    await openVisualUser(page, `title-${size.name}`, "dark", size.width, size.name === "390" ? 844 : size.height);
    await page.goto(GRID);
    await expect(page.getByRole("button", { name: /^Add Stub Movie 1 to your watchlist$/ })).toBeVisible();

    // As a sheet: tapping the poster opens it over the grid
    await page.getByRole("link", { name: "Stub Movie 1: details", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Stub Movie 1" });
    await expect(sheet.getByRole("heading", { level: 1, name: "Stub Movie 1" })).toBeVisible();
    await expect(sheet.getByText("Streaming on:")).toBeVisible();
    await steady(page);
    await page.mouse.move(0, 0);
    // Just the sheet: the Discover feed behind it is shuffled, so it isn't part of the picture.
    await expect(sheet).toHaveScreenshot(`title-sheet-${size.name}.png`, {
      animations: "disabled",
      mask: [years(sheet)],
      maskColor: "#808080",
    });

    // As a full page: a direct link
    await page.goto(`/movie/${MOVIE_BASE + 1}`);
    await expect(page.getByRole("heading", { level: 1, name: "Stub Movie 1" })).toBeVisible();
    await expect(page.getByText("Streaming on:")).toBeVisible();
    await steady(page);
    await page.mouse.move(0, 0);
    await shot(page, `title-page-${size.name}.png`, { fullPage: true });
  });
}

test("Where to watch: your service (link), your service (plain label), rent or buy", async ({ page }) => {
  await openVisualUser(page, "wtw", "dark", 390, 844);
  // Save two services: Netflix (we have a link for it) and the plain "Stub Stream" (we don't)
  const saved = await page.request.patch("/api/user/streaming", { data: { streamingServices: [8, 1008] } });
  expect(saved.ok()).toBeTruthy();

  const where = () => page.locator('section[aria-label="Where to watch"]');
  const open = async (n: number) => {
    await page.goto(`/movie/${MOVIE_BASE + n}`);
    await expect(page.getByRole("heading", { level: 1, name: `Stub Movie ${n}` })).toBeVisible();
    await steady(page);
    await expect(where()).toBeVisible();
  };

  // 29: on Netflix, a button that opens the service
  await open(29);
  await expect(page.getByRole("link", { name: "Watch Stub Movie 29 on Netflix (opens in a new tab)" })).toBeVisible();
  await expect(where()).toHaveScreenshot("where-to-watch-link.png", { animations: "disabled" });

  // 1: on a service of yours with no working link: a plain label, not a link
  await open(1);
  await expect(page.getByText("On Stub Stream")).toBeVisible();
  await expect(where()).toHaveScreenshot("where-to-watch-plain.png", { animations: "disabled" });

  // 30: rent or buy only, with the list opened
  await open(30);
  await page.getByRole("button", { name: /^Rent or buy on/ }).click();
  await expect(where()).toHaveScreenshot("where-to-watch-rent-buy.png", { animations: "disabled" });
});
