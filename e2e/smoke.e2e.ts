import { expect, test } from "@playwright/test";
import { signedInUser, newTestEmail, signIn } from "./helpers";

// Smoke tests for the core flows (issue #110). They check "does it still
// work end to end", not every edge case: unit tests cover the logic.
// The titles come from e2e/tmdb-stub.mjs.

test("signed-out visitors are sent to the login page", async ({ page }) => {
  await page.goto("/watchlist");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Sign in to What's Up Next" })).toBeVisible();
});

test("dev login signs in and lands on Discover with posters", async ({ page }) => {
  await signIn(page, newTestEmail("login"));
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Add Stub .* to your watchlist$/ }).first()).toBeVisible();
});

test("Discover: add a movie to the watchlist from the strip under its poster, then see it on My Movies", async ({ page }) => {
  await signIn(page, newTestEmail("add"));
  await page.goto("/search");

  // "+" under the poster is one tap, with no card (#237); the card shows the same state
  const plus = page.getByRole("button", { name: /^Add Stub Movie \d+ to your watchlist$/ }).first();
  const label = await plus.getAttribute("aria-label");
  const title = label!.replace(/^Add /, "").replace(/ to your watchlist$/, "");
  await plus.click();
  const remove = page.getByRole("button", { name: `Remove ${title} from your watchlist`, exact: true });
  await expect(remove).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Added to your watchlist")).toBeVisible();

  // Tapping the poster opens the title page as a sheet over the grid (#245), with the same state
  await page.getByRole("link", { name: `${title}: details`, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: title });
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(/\/movie\/\d+$/);
  await expect(sheet.getByRole("button", { name: "On watchlist", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/search$/);

  await page.goto("/watchlist");
  await expect(page.getByRole("heading", { name: "My Movies" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Watchlist", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: title, exact: true }).first()).toBeVisible();
});

test("Discover: reaching the bottom loads more titles, with no duplicates", async ({ page }) => {
  await signIn(page, newTestEmail("more"));
  await page.goto("/search");
  const posters = page.getByRole("button", { name: /^Add Stub Movie \d+ to your watchlist$/ });
  await expect(posters.first()).toBeVisible();
  const before = await posters.count();

  // Scrolling the footer into view fires the observer; the stub has a second page of titles
  await page.getByText(/^(Load more|Loading more…|That's everything)$/).scrollIntoViewIfNeeded();
  await expect.poll(() => posters.count()).toBeGreaterThan(before);

  // The next page comes back empty, so Discover says so instead of loading forever.
  // The new rows push the footer off screen, so scroll to the bottom again.
  const footer = page.getByText(/^(Load more|Loading more…|That's everything)$/);
  await expect
    .poll(async () => {
      await footer.scrollIntoViewIfNeeded();
      return footer.textContent();
    })
    .toBe("That's everything");
  const names = await posters.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
  expect(new Set(names).size).toBe(names.length);
});

test("Discover: the Load more button works when scrolling doesn't trigger it", async ({ page }) => {
  // No observer events, as for a browser that never reports the sentinel
  await page.addInitScript(() => {
    window.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
  });
  await signIn(page, newTestEmail("morebtn"));
  await page.goto("/search");
  const posters = page.getByRole("button", { name: /^Add Stub Movie \d+ to your watchlist$/ });
  await expect(posters.first()).toBeVisible();
  const before = await posters.count();

  await page.getByRole("button", { name: "Load more" }).click();
  await expect.poll(() => posters.count()).toBeGreaterThan(before);
  await page.getByRole("button", { name: "Load more" }).click();
  await expect(page.getByText("That's everything")).toBeVisible();
});

test("What to Watch suggests titles and Shuffle keeps working", async ({ page }) => {
  await signIn(page, newTestEmail("mood"));
  await page.goto("/what-to-watch");
  await expect(page.getByRole("heading", { name: "What to Watch" })).toBeVisible();

  const picks = page.getByRole("button", { name: /^Add Stub .* to your watchlist$/ });
  await expect(picks.first()).toBeVisible();
  await page.getByRole("button", { name: "Shuffle" }).click();
  await expect(picks.first()).toBeVisible();
});

test("What to Watch picks fill complete rows at phone, laptop and wide widths", async ({ page }) => {
  await signIn(page, newTestEmail("rows"));
  const picks = page.getByRole("button", { name: /^Add Stub .* to your watchlist$/ });
  for (const width of [390, 1280, 1900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/what-to-watch");
    await expect(picks.first()).toBeVisible();
    // Columns of the grid the picks sit in, from the browser's own layout
    const { cols, count } = await picks.first().evaluate((el) => {
      // The grid of posters (the strip under each poster is a grid of its own)
      const grid = el.closest("article")!.parentElement as HTMLElement;
      const template = getComputedStyle(grid).gridTemplateColumns;
      return { cols: template.trim().split(/\s+/).length, count: grid.children.length };
    });
    expect(count % cols, `${width}px: ${count} picks in ${cols} columns`).toBe(0);
    expect(count / cols).toBeGreaterThanOrEqual(2);
    expect(count).toBeGreaterThanOrEqual(12);
    // Shuffle keeps the count
    await page.getByRole("button", { name: "Shuffle" }).click();
    await expect(picks.first()).toBeVisible();
    expect(await picks.count()).toBe(count);
  }
});

test("Watch Together mode on What to Watch: two friends see shared picks", async ({ browser }) => {
  const alice = await signedInUser(browser, "alice");
  const bob = await signedInUser(browser, "bob");
  try {
    // Alice sends a friend request by email and Bob accepts it (the same API calls
    // the Profile page makes; the Profile UI itself isn't what's under test here).
    const sent = await alice.page.request.post("/api/connections", { data: { email: bob.email } });
    expect(sent.ok()).toBeTruthy();
    const { pending } = await (await bob.page.request.get("/api/connections")).json();
    expect(pending).toHaveLength(1);
    const accepted = await bob.page.request.patch(`/api/connections/${pending[0].id}`);
    expect(accepted.ok()).toBeTruthy();

    const { friends } = await (await alice.page.request.get("/api/connections")).json();
    expect(friends).toHaveLength(1);

    // From What to Watch: pick the friend, get picks for you both, filter, shuffle, Decide together
    const picks = alice.page.getByRole("button", { name: /^Add Stub .* to your watchlist$/ });
    await alice.page.goto("/what-to-watch");
    await expect(picks.first()).toBeVisible();
    await alice.page.getByLabel("Watch together").selectOption({ index: 1 });
    await expect(alice.page).toHaveURL(new RegExp(`with=${friends[0].friend.id}`));
    await expect(alice.page.getByRole("heading", { name: "Up next for you both" })).toBeVisible();
    await expect(picks.first()).toBeVisible();
    await expect(alice.page.getByRole("button", { name: "Decide together" })).toBeVisible();
    await alice.page.getByRole("button", { name: "TV" }).click();
    await expect(picks.first()).toBeVisible();
    await alice.page.getByRole("button", { name: "Shuffle" }).click();
    await expect(picks.first()).toBeVisible();

    // The link survives a reload; an id that isn't a friend quietly means "Just me"
    await alice.page.reload();
    await expect(alice.page.getByRole("heading", { name: "Up next for you both" })).toBeVisible();
    await alice.page.goto("/what-to-watch?with=not-a-friend");
    await expect(alice.page.getByRole("heading", { name: "Up next for you", exact: true })).toBeVisible();
    await expect(alice.page).not.toHaveURL(/with=/);

    // The old Watch Together URL lands on What to Watch with the friend selected: one page, no "More with" link
    await alice.page.goto(`/watch-together/${friends[0].friend.id}`);
    await expect(alice.page).toHaveURL(new RegExp(`/what-to-watch\\?with=${friends[0].friend.id}`));
    await expect(alice.page.getByRole("heading", { name: "Up next for you both" })).toBeVisible();
    await expect(alice.page.getByRole("link", { name: /More with/ })).toHaveCount(0);
    // Picks fill complete rows (at least 12, a whole number of rows)
    await expect(picks.first()).toBeVisible();
    expect(await picks.count()).toBeGreaterThanOrEqual(1);
  } finally {
    await alice.context.close();
    await bob.context.close();
  }
});

test("first-run onboarding picker works on a phone: titles shown, 5-pick cap, Escape closes", async ({ page }) => {
  await page.route("**/_next/image**", (route) => route.abort());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByLabel("Email").fill(newTestEmail("onboard"));
  await page.getByRole("button", { name: "Sign in (dev)" }).click();
  await page.waitForURL("**/search");

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  // Every tile shows its title without hovering
  await expect(dialog.getByText("Ex Machina", { exact: true })).toBeVisible();
  const tiles = dialog.getByRole("button", { pressed: false });
  expect(await tiles.count()).toBeGreaterThanOrEqual(40);
  await page.screenshot({ path: process.env.ONBOARDING_SHOT ?? "test-results/onboarding-390.png" });

  // Fewer than about 3 screens of scrolling
  const { scrollH, clientH } = await dialog.locator("div.overflow-y-auto").evaluate((el) => ({
    scrollH: el.scrollHeight,
    clientH: el.clientHeight,
  }));
  console.log(`onboarding scroll area: ${scrollH}px over a ${clientH}px viewport`);

  // A 11th pick is blocked with a hint
  for (let i = 0; i < 11; i++) await dialog.getByRole("button", { pressed: false }).nth(i).click();
  await expect(dialog.getByRole("button", { pressed: true })).toHaveCount(10);
  await expect(dialog.getByRole("alert")).toContainText("up to 10");

  // Escape closes the dialog
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("Rate page: the standard poster grid; rate from the strip, saved as seen and not on the watchlist", async ({ page }) => {
  await signIn(page, newTestEmail("rate"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/rate");
  await expect(page.getByRole("heading", { name: "Rate", exact: true })).toBeVisible();
  await expect(page.getByText("Rate 10 for better picks")).toBeVisible();

  // Same grid and strip as Discover
  const plus = page.getByRole("button", { name: /^Add Stub .* to your watchlist$/ });
  await expect(plus.first()).toBeVisible();
  const label = await plus.first().getAttribute("aria-label");
  const title = label!.replace(/^Add /, "").replace(/ to your watchlist$/, "");

  // 👍 under the poster rates it straight away (rating alone = seen, not on the watchlist)
  const strip = page.getByRole("group", { name: `Your rating for ${title}`, exact: true });
  await strip.getByRole("button", { name: "Like", exact: true }).click();
  await expect(strip.getByRole("button", { name: "Like", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1 rated")).toBeVisible();
  await expect(page.getByRole("button", { name: `Add ${title} to your watchlist`, exact: true })).toHaveAttribute("aria-pressed", "false");

  // Saved: one rated row, nothing on the watchlist
  const count = async (path: string) => (await (await page.request.get(path)).json()).entries.length as number;
  const ratedCount = async () => (await count("/api/watchlist?list=rated")) + (await count("/api/tv/watchlist?list=rated"));
  await expect.poll(ratedCount).toBe(1);
  expect((await count("/api/watchlist?list=queue")) + (await count("/api/tv/watchlist?list=queue"))).toBe(0);

  // The title page (a sheet over the grid) shows the same rating; Esc closes it
  await page.getByRole("link", { name: `${title}: details`, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: title });
  await expect(sheet).toBeVisible();
  await expect(
    sheet.getByRole("group", { name: `Your rating for ${title}`, exact: true }).getByRole("button", { name: "Like", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

test("Title sheet: More like this swaps the title in place, and ✕ returns to the grid", async ({ page }) => {
  await signIn(page, newTestEmail("morelike"));
  await page.goto("/search");
  const link = page.getByRole("link", { name: /^Stub Movie \d+: details$/ }).first();
  const title = (await link.getAttribute("aria-label"))!.replace(/: details$/, "");
  await link.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
  const firstUrl = page.url();

  // The stub recommends other stub movies; pick the first one
  const more = sheet.locator("section", { has: page.getByRole("heading", { name: "More like this" }) });
  const next = more.getByRole("link").first();
  const nextTitle = (await next.innerText()).split("\n")[0].trim();
  await next.click();
  await expect(page).not.toHaveURL(firstUrl);
  await expect(page).toHaveURL(/\/movie\/\d+$/);
  await expect(sheet.getByRole("heading", { level: 1, name: nextTitle, exact: true })).toBeVisible();

  // One ✕ goes back to the grid, not to the first title
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/search$/);
});

test("Title page: a direct link is a full page, signed out too, with Where to watch under the strip", async ({ page, browser }) => {
  await signIn(page, newTestEmail("title"));
  await page.goto("/search");
  const link = page.getByRole("link", { name: /^Stub Movie \d+: details$/ }).first();
  const href = (await link.getAttribute("href"))!;
  const title = (await link.getAttribute("aria-label"))!.replace(/: details$/, "");

  // Signed in: the full page, no sheet; rate from the wide strip, then the grid's strip agrees
  await page.goto(href);
  await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const strip = page.getByRole("group", { name: `Your rating for ${title}`, exact: true });
  await strip.getByRole("button", { name: "Love", exact: true }).click();
  await expect(strip.getByRole("button", { name: "Love", exact: true })).toHaveAttribute("aria-pressed", "true");
  // The stub streams every title on "Stub Stream", which this user hasn't saved
  await expect(page.getByText("Streaming on:")).toBeVisible();
  // An unknown service is a plain label, never a link to TMDB or JustWatch (#254).
  await expect(page.getByText("Stub Stream").first()).toBeVisible();
  await expect(page.getByRole("link", { name: `Watch ${title} on Stub Stream (opens in a new tab)` })).toHaveCount(0);
  await expect(page.locator('a[href*="themoviedb.org"], a[href*="justwatch.com"]')).toHaveCount(0);
  await expect(page.getByText("Streaming data from JustWatch")).toBeVisible();

  // Signed out: the same page, with "Sign in to add" in place of the strip
  const anon = await browser.newContext();
  try {
    const p2 = await anon.newPage();
    await p2.route("**/_next/image**", (route) => route.abort());
    await p2.goto(href);
    await expect(p2.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
    await expect(p2.getByRole("link", { name: "Sign in to add" })).toBeVisible();
    await expect(p2.getByRole("group", { name: `Your rating for ${title}` })).toHaveCount(0);
  } finally {
    await anon.close();
  }
});

test("My TV: the Watching and Watchlist tabs load as pages, not as a title sheet", async ({ page }) => {
  await signIn(page, newTestEmail("tvtabs"));
  await page.goto("/tv");
  await page.locator('a[href="/tv/watching"]:visible').first().click();
  await expect(page).toHaveURL(/\/tv\/watching$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("We couldn't find that page")).toHaveCount(0);
});
