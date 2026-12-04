# #245: One title page (shown as a sheet or a page), backdrop hero, Where to watch near the top

Issue #245, PR #246. Builds on #237 (`docs/design/237-poster-actions/spec.md`). The house rules this follows are in the draft **`docs/design/style-guide.md`**.

**Decided by the owner (rounds 1–2):**
- **Direction C:** the backdrop is the hero.
- A **bigger desktop poster**, about half the hero's height.
- The **strip under the title** on desktop.
- **Fix the desktop title scrim.**
- **"Edit" (note) and "Show again" turn grey:** purple only means "on your watchlist".

**This round (3):**
1. The card and the title page become **one design**: the card is the title page shown as a sheet over the grid (§1).
2. A **Where to watch** row directly under the strip (§3).
3. Contact sheets at 390 (10 titles) and 1280 (4 titles).
4. A draft style guide.

All images are real screenshots of the local app (main at #242, dev login, Playwright) restyled in the browser with the app's tokens and Lucide icons. Provider lists are **real TMDB data** for a test user subscribed to Netflix, HBO Max, Prime Video, Paramount+, Apple TV and fuboTV. The loved + on watchlist state is drawn by the mock; no rows were saved.

| | Images |
|---|---|
| **10 titles at 390** | **`65-contact-sheet-390.jpg`**; each one is `60-NN-<title>-390` |
| **4 titles at 1280** | **`66-contact-sheet-1280.jpg`**; each one is `61-NN-<title>-1280` |
| The card as a sheet | `70-sheet-390`, `71-sheet-1280`, `72-sheet-1280-light` |
| Where to watch states | yours: `60-01` (one), `60-08` / `60-10` (two); not on yours: `60-03`, `60-04`; no services saved: `64-04-…-no-services-saved`; buy only: `60-09`; TV: `60-06`; "Also on" opened: `62-01-…-also-on-open` |
| Light theme | `63-10-naked-gun-390-light`, `72-sheet-1280-light` |
| Today | `02-before-card-*`, `03-before-detail-*` |
| Round 1, A (for comparison) | `10-…16-A-*` |

Round 2's per-title C shots and card mocks are superseded by these (they're in the branch history, commit `cc1334d`).

## 1. One title page, two ways to show it

There is **one component, `TitlePage`**, with the same content, order and style everywhere. Tapping a poster shows it **as a sheet over the grid**; a shared link, a refresh or "open in new tab" shows it **as a full page**. Closing the sheet returns you to the grid exactly where you were.

**What differs between the sheet and the page (and nothing else does):**

| | Sheet (from a poster) | Page (link, refresh, new tab) |
|---|---|---|
| Frame | Phone: full height under a 12px gap, `rounded-t-sheet`, 36 × 4 grabber. Desktop: centred, `w-[min(1120px,100vw-64px)]`, 24px top and bottom, `rounded-sheet`, page behind at 30% brightness | The normal page with the nav |
| Close | A 44px round **✕** over the image's top-right corner (`bg-black/55 text-white`, fixed black/white because it sits on art), plus Esc, a tap on the dimmed grid, and swipe down on phones | None (the browser's back) |
| Nav bar | Covered by the sheet | Shown |
| Scroll | Inside the sheet; the grid behind keeps its scroll position | The page |
| URL | Becomes `/movie/{id}` (or `/tv/{id}`), so Share, refresh and back all work | Same URL |

**How to build it: Next.js intercepting + parallel routes** (read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/intercepting-routes.md` and `parallel-routes.md` first).
- `app/movie/[id]/page.tsx` and `app/tv/[id]/page.tsx` render `<TitlePage>` as a full page, as now.
- An `@sheet` slot in the signed-in layout intercepts `/movie/[id]` and `/tv/[id]` and renders the **same** `<TitlePage>` inside `<Sheet>`. Close is `router.back()`.
- `PosterCard`'s poster link already points to `/movie/{id}`. Its `onClick` that opens `MovieDetailModal` goes, so a plain tap navigates and the route shows the sheet.
- **Remove** `MovieDetailModal`, `TVShowDetailModal` and `CardActions` once nothing uses them. The sheet replaces them, and with them goes the duplicate client-side fetching (credits, providers, recommendations): the sheet gets the server-rendered page data.
- TV-only parts of today's TV card (season and episode progress) move into `TitlePage` for TV. Check `TVShowDetailModal` for anything else before deleting it.
- Focus: focus moves into the sheet on open (to the ✕), is trapped while it's open, and returns to the poster on close. `role="dialog" aria-modal="true" aria-labelledby="detail-title"`. Body scroll is locked while open. Motion: the sheet slides up 200ms `ease-overlay` (off under `prefers-reduced-motion`; then it just appears).

**Why one component:** the card and the page drifted apart once already (round 1). With one component they can't, and every future change, such as Where to watch, lands in both at once.

## 2. The hero (direction C, approved)

- **Phone (<640):** no small poster.
  - The backdrop is a full-bleed `aspect-[4/3]` image with the grid's Trailer band (44px) along its bottom.
  - Behind the text, the same image is blurred (`blur-[36px] saturate-[1.15] scale-125 opacity-70`) under a scrim from `bg 45%` to `bg 82%` at 340px to `bg` at 640px.
  - **No backdrop:** the poster (184px, centred, 36px band) on `DetailHero`'s `FALLBACK` glow (`60-09`).
- **Desktop (≥1024; 640–1023 uses `sm:w-56`):**
  - Today's full-bleed backdrop with the **stronger scrim** `linear-gradient(to top, bg 0%, bg/92% 30%, bg/80% 60%, bg/50% 100%)`.
  - Poster **`lg:w-72`** (288px, about half the hero's height) with the 44px Trailer band.
- **Order in the text column (all widths):**
  1. Eyebrow ("Movie" / "TV series": the "· On X" part goes, because the Where to watch row now says it)
  2. Title and meta
  3. **Strip**
  4. **Where to watch** (§3)
  5. Tagline, overview, credits
  6. **The quiet row:** Add a note · Not for me · Share (§4)
- **Strip** (`PosterStrip variant="wide"`):
  - `grid h-11 grid-cols-[1fr_1fr_1fr_1.6fr] rounded-card bg-surface-2 shadow-card overflow-hidden touch-manipulation`, `max-w-[480px]`, with 22px icons.
  - The Watchlist cell is `Plus` + "Watchlist" in `text-text`. When on, it's solid `bg-accent text-white` with `Check` + "On watchlist".
  - Loading: disabled (`opacity-60`, `aria-disabled`). Failed: "Couldn't load your lists. Retry". Signed out: no strip; "Sign in to add" sits in its place.

## 3. Where to watch, directly under the strip

It replaces today's tiny eyebrow mention and the "Where to watch" shelf further down; remove that shelf.

```
[logo] Watch on HBO Max          ↗      ← your services: one button each
[logo] Watch on fuboTV           ↗
(◎◎◎) Also on TNT, TBS and 1 more   ⌄   ← other streaming services, collapsed
(◎◎◎) Rent or buy on Amazon Video, Apple TV Store and 5 more   ⌄   ← collapsed
```

**Pieces**
- **"Watch on {service}" button** (your services):
  - `flex h-12 items-center gap-3 rounded-control border border-border bg-surface-2 pl-2.5 pr-3.5 text-[15px] font-bold text-text`.
  - A 28px logo (`rounded-[7px]`), the label, then a 16px Lucide `ExternalLink` in `text-muted` at the end.
  - Phone: each button is full width, stacked with `gap-2`. ≥640: they sit in a row (`min-w-60`, wrap).
- **Disclosure line** ("Also on …", "Rent or buy on …"):
  - `<button aria-expanded>`, `min-h-11 text-sm text-muted`.
  - Up to 3 overlapping 20px logos (each ringed `0 0 0 2px bg`), then the text "{label} A, B and N more", then a 16px `ChevronDown`, which becomes `ChevronUp` when open.
  - Open, it lists **chips** (`h-11 rounded-control border border-border px-3 text-sm font-bold text-text`, a 24px logo, the name, the kind in `text-meta text-muted` for rent/buy, and a 14px `ExternalLink`) (`62-01`).
- **Logos are the only colour in this row.** Everything else is `text`, `muted`, `surface-2` and `border`.

**Rules**
- **Your services first**, then other streaming, then rent/buy. That's the order `buildProviderOptions` already produces.
- **Name the service, not the plan:** "Paramount+", not "Paramount Plus Premium"; "Netflix", not "Netflix Standard with Ads". Use the canonical service from `lib/providers.ts`.
- **Hide add-on channels of a service you already have:** "HBO Max Amazon Channel" disappears when you have HBO Max. Match on the canonical service, not the name.
- Direct services come before add-on channels ("AMC+" before "AMC Plus Apple TV channel").
- At most **2 "Watch on" buttons**. A third of your services goes first in "Also on".

**States** (all in the contact sheet)
| State | What shows | Image |
|---|---|---|
| On one of your services | One "Watch on X" button; "Also on …" if there are others | `60-01`, `60-05`, `60-06`, `60-07` |
| On several of yours | Two buttons | `60-08`, `60-10` |
| Streaming, none of yours | "Not on your services. Streaming on:", then up to 3 quiet chips, then "Also on …" for the rest | `60-03`, `60-04` |
| No services saved yet | "Streaming on:" with **"Add your services"** (link to `/profile`, `text-text underline`) on the right, then chips | `64-04` |
| Not streaming, rent/buy only | "Not streaming right now." + "Buy on …" / "Rent or buy on …" | `60-09` |
| Nothing anywhere | "Not available to stream, rent or buy in the US yet." | (no sample had this) |
| TV | The same rules. TMDB's providers are per show, not per season, so don't claim "all seasons" | `60-06`, `61-06` |
| Signed out | No "yours": "Streaming on:" + chips, with "Sign in to see your services first" in place of "Add your services" | (not mocked) |

**Where the buttons go (owner decision, §Q2 in the PR).** TMDB gives **no link to a title on a service**, only one JustWatch watch page per title (`results.US.link`). Options:
- **(a) Recommended:** a small map in `lib/providers.ts` of **each service's search URL** for the 8–10 services people actually save (Netflix `https://www.netflix.com/search?q=`, Max, Prime Video, Disney+, Hulu, Apple TV, Paramount+, Peacock …), with the title in the query. On phones these open the service's app when it's installed. For any service not in the map, fall back to the JustWatch page.
- (b) Every button opens TMDB's JustWatch page: one hop more, but no map to maintain.
- Either way, links open in a new tab (`target="_blank" rel="noopener noreferrer"`), and the label says "Watch on X" (`aria-label="Watch {title} on X (opens in a new tab)"`).
- **Attribution:** TMDB's terms ask apps that show watch-provider data to credit JustWatch. The app doesn't today. Add "Streaming data from JustWatch" in `text-meta text-muted` at the end of an opened list (or in the footer).

## 4. The quiet row (note, Not for me, Share)

The card's note and "Not for me" now live on the title page, so they're on the full page too. They join Share in one row at the end of the text column: **Add a note · Not for me · Share**.
- Each is `inline-flex h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted hover:text-text`, with 16px Lucide `Pencil`, `Ban` and `Share2`.
- Share becomes quiet too. It's a secondary action, and the strip and Where to watch are the main ones.
- "Not for me" hides once rated, as today. Hidden state: "Hidden from your picks · **Show again**" (`text-muted underline`).
- Tapping "Add a note" opens `NoteLine`'s text box **in place of the row**. The saved note shows above the row as today's 2-line summary, with **"Edit"** in `text-muted underline`.
- Nothing in this row is purple.

## 5. Readability (worst single pixel behind the text; needs 4.5:1 for the band label, 3:1 for the display title)

| | Trailer band | Title |
|---|---|---|
| 10 titles at 390 | worst **6.9** (Severance); all others 7.9–12.1 | worst **13.5** (Mad Max); light theme 13.0 |
| 4 titles at 1280 | worst **7.1** (Barbie) | worst **7.2** (Barbie); today's page measures **3.1** on Barbie |
| Round 2, Borat at 1280 (busiest backdrop sampled) | **6.5** | **7.4** (today **2.3**) |

Every band and title passes. The stronger desktop scrim is what fixes today's failure.

## 6. Accessibility (Vercel Web Interface Guidelines)

- **Tap targets:**
  - Strip cells 74 × 44 at 390.
  - "Watch on" buttons full width × 48.
  - Disclosure lines full width × 44, and chips 44 tall.
  - The quiet row items 44 tall.
  - The sheet's ✕ 44 × 44.
  - **No rules bent.**
- External links say so in the accessible name. Disclosures use `aria-expanded` + `aria-controls`. Logos are `alt=""` (the name is in the text).
- Sheet: `role="dialog"`, `aria-modal`, `aria-labelledby="detail-title"`, focus trap, Esc closes, focus returns to the poster, and the swipe-down has the ✕ and Esc as alternatives.
- Focus: visible `outline-focus` everywhere. The band and ✕ have inset white outlines (they're on art).
- Colour is never the only signal: selected = filled + coloured, and Watchlist on = `✓` + "On watchlist".
- Reduced motion: the sheet appears without sliding, and the strip's press scale is off.

## 7. Tokens

**No new tokens.**
- The scrims use `--color-bg` through `color-mix`.
- The band and ✕ use fixed black and white because they sit on art.
- Logos bring their own colour, and that's the only place colour enters outside the meaning colours.

## Not changing

The grid and its strip and band, toasts and their copy, Cast and More like this (they move below the hero as today), and the meta line.
