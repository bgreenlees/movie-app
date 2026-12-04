# #245: The title card and detail page, in the poster strip's family

Issue #245. Builds on #237 (`docs/design/237-poster-actions/spec.md`), whose decisions all stand: flat Lucide icons, colour only for meaning (red heart = loved, blue thumb = liked, solid purple = on your watchlist), "Watchlist" wording, and the trailer band.

**Round 2 (owner feedback on PR #246):** the owner liked the full-bleed backdrop on the detail page (`14-A-detail-390`), but found the poster and controls poorly sized against it. Two images of the same film compete, the small poster floats in a corner, and the strip, sized for a grid poster, is the smallest thing on the page even though it's the main action. **Direction C** answers that. It's sampled on 10 real titles. B is dropped, and A is kept for comparison.

The images are real screenshots of the local app (dev login, Playwright, main at #242) at 390×844 and 1280×900. The "after" images restyle the live pages in the browser using the app's tokens and Lucide icons. The yellow tags (A only) are notes: don't build them. The round "N" is the Next.js dev badge.

| | Image |
|---|---|
| Today | `02-before-card-{390,1280}[-light]`, `03-before-detail-{390,1280}[-light]` |
| **C: detail page, 10 titles at 390 (recommended)** | **`50-C-contact-sheet-390.jpg`** (all 10 side by side); each one is `30-C-NN-<title>-390` |
| C: detail page at 1280 | `31-C-01-barbie-1280`, `31-C-02-the-batman-1280`, `31-C-05-borat-1280` |
| C: light theme, loved + on watchlist | `32-C-10-naked-gun-390-light` |
| **C: card (recommended)** | `40-C-card-390`, `40-C-card-390-loved-on-watchlist`, `40-C-card-1280`, `40-C-card-390-light` |
| A: poster + strip (for comparison) | card `10-A-card-390`, `11-A-…-loved-on-watchlist`, `12-A-card-1280`, `13-A-card-390-light`; detail `14-A-detail-390`, `15-A-detail-1280`, `16-A-detail-1280-light-loved` |

**The 10 titles:**
1. Barbie: a very bright backdrop.
2. The Batman: near-black.
3. Mad Max: Fury Road: a busy action still.
4. The Breakfast Club: faces in the lower third.
5. Borat: a long title (5 lines on a phone).
6. Severance: a TV show.
7. Spider-Man: Into the Spider-Verse: animated.
8. Casablanca: 1943, black and white.
9. Dirty Hands: no backdrop on TMDB.
10. The Naked Gun: loved + on watchlist.

Desktop shots are of 1, 2 and 5. Title 10's state is drawn by the mock; no rows were saved.

## What's wrong today, and how each direction fixes it

| Problem | **C: backdrop hero** | A: poster + strip |
|---|---|---|
| 1. Rating and Watchlist are two boxes with empty space | One strip, **full width**, 44px tall: `👎 👍 ♥ + Watchlist`, with the word visible | The grid's strip under the poster (`+` only) |
| 2. Trailer is the loudest thing | The grid's band along the bottom of the hero image | The band on the poster |
| 3. ✎ ⊘ text symbols; purple "Add a note" | Lucide `Pencil` / `Ban`, grey | Same |
| 4. Poster small and below the buttons | Phone: no small poster, so the backdrop is the one hero image. Desktop: a bigger poster (288px) anchors the page. Card: the backdrop is the hero | The poster comes first in the card |
| Owner, round 2: strip is the smallest thing | The strip is as wide as the text column, the biggest control on the page | Strip cells 39–40px on phones |

## 1. Direction C: the backdrop is the hero

### 1.1 Detail page, phone (<640)
- **Drop the small poster.** The backdrop becomes a full-bleed image block at the top: `aspect-[4/3]`, `object-cover`, centred. 4:3 rather than 16:9 makes it about 290px tall on a 390 phone, big enough to feel like the hero, while still showing the full height of a 16:9 frame (only the sides are cropped).
- **Trailer band along its bottom:** the grid's band at **44px** (the full width makes a 44px target affordable): black scrim `linear-gradient(to top, rgb(0 0 0/.72) 0, rgb(0 0 0/.66) 44px, transparent 88px)`, a 1px `white/20` top edge, and "▷ Trailer" in `white/80`, 14px bold, 16px `Play`.
- **Atmosphere under the text:** the same backdrop again, behind the whole section, `blur(36px) saturate(1.15) scale(1.25) opacity-70`, under a scrim that goes from `bg 45%` to `bg 82%` at 340px and to `bg` at 640px. That's why the page isn't plain black (the owner's "more dynamic"), and the text still sits on near-`bg`. It uses `--color-bg`, so it works in light theme (`32-C-…-light`).
- **Order under the image:** eyebrow, title, meta, **strip**, tagline, overview, credits, Share. That's today's order, with the strip moved up from the bottom row to right under the meta, because it's the main action.
- **No backdrop** (`09`): the poster becomes the hero image, centred, 184px wide, with the grid's 36px band, on today's accent-glow fallback (`DetailHero`'s `FALLBACK`). So there's still one image with a Trailer band, never an empty box.

### 1.2 Detail page, desktop (≥1024; 640–1023 follows the same rule at `sm:w-56`)
- **Keep today's full-bleed backdrop** behind the hero, with a **stronger scrim** (below).
- **Poster `w-72` (288px; today 240)**, with the Trailer band on it (44px). It anchors the left side, at about half the hero's height. A third of the hero height would be about 155px wide, smaller than today, and that would float even more, so I read "anchor" as "bigger". Say if you meant smaller.
- **The strip goes under the title, not under the poster.** It sits right after the meta line, `max-w-[480px]`, the same component as on the phone. Why there:
  1. It's the same rule at every width (strip follows the meta), so a phone user and a desktop user learn one layout.
  2. The strip sits where you're already reading (title, meta, then rate), rather than 300px away at the bottom left.
  3. The poster stays a clean image. Two images already compete, and making the poster a control panel would add a third thing to look at.
  4. At 480px the Watchlist cell can carry its word.
- The actions row keeps **Share** only.

### 1.3 The strip, full width (`PosterStrip` gets a `wide` variant)
- `grid h-11 grid-cols-[1fr_1fr_1fr_1.6fr] rounded-card bg-surface-2 shadow-card overflow-hidden touch-manipulation`. The rating cells have the same icons, colours and states as the grid (22px icons). The Watchlist cell is `Plus` + **"Watchlist"** in `text-text`, 15px bold. When on, it's **solid `bg-accent text-white`** with `Check` + **"On watchlist"**.
- Widths at 390: rating cells 74px, Watchlist 136px. At 480: 92 / 147.
- "Watchlist" uses `text-text`, not the grid's `text-muted`, because here it's a labelled main action, not one of four equal icons.

### 1.4 Card (modal): C too
**The card can have the backdrop:** `/api/movies/[id]/credits` (and the TV equivalent) already fetch the TMDB record that holds `backdrop_path`; they just don't return it yet. Add one field, with no extra request.
- **Layout:** the header (title, Share, close) is unchanged. Under it, the backdrop runs edge to edge: `-mx-5 -mt-5`, `aspect-video` (phone) and `sm:aspect-[2/1]` (desktop, 336px tall in the 672px card; the mock's 16:9 is 378px), with the 44px Trailer band. Then come the full-width strip, the note row (`Pencil` / `Ban`, grey), tagline, overview, credits, and the rest as today.
- **The small poster leaves the card.** The card opens over the grid, with the poster you tapped right behind it, so the card doesn't need to repeat it. This also gives the card the same top as the detail page, so "card → Open full page" feels like one place.
- **No backdrop:** use A's layout for that card (the poster with band and strip at the top left), so the card still opens on an image.
- **Loading:** a `aspect-video` `SkeletonBlock` for the image and a disabled strip (`opacity-60`, `aria-disabled`), so nothing jumps.

### 1.5 Readability: the worst pixel, measured
I measured every sample by hiding the text, screenshotting what's behind it, and taking the **single worst pixel** against the text colour. That's stricter than WCAG's averaged check. The band label is `white/80` (14px bold), which needs 4.5:1. The title is 30–56px display, which needs 3:1.

| Sample (390 unless noted) | Trailer band | Title |
|---|---|---|
| 01 Barbie (bright) | 7.9 | 15.0 |
| 02 The Batman (dark) | 12.1 | 17.4 |
| 03 Mad Max | 7.9 | 13.4 |
| 04 The Breakfast Club | 9.2 | 16.1 |
| 05 Borat | 11.7 | 16.5 |
| **06 Severance (worst band)** | **6.9** | 15.4 |
| 07 Spider-Verse | 7.9 | 16.0 |
| 08 Casablanca | 10.9 | 15.6 |
| 09 Dirty Hands (fallback) | 8.7 | 14.7 |
| 10 The Naked Gun / light theme | 10.9 / 10.9 | 14.9 / **12.8** |
| 01 Barbie 1280 | 7.2 | 9.1 (today: **3.1**) |
| 02 The Batman 1280 | 13.0 | 13.5 (today: 6.3) |
| **05 Borat 1280 (worst)** | **6.5** | **7.4** (today: **2.3**) |
| Card 390 / 1280 | 11.1 / 10.4 | n/a (header title) |

- **Worst Trailer band: 6.5:1** (Borat poster, desktop); every band passes 4.5:1.
- **Worst title: 7.4:1** (Borat, desktop). On phones every title is at least 12.8:1, because it sits under the image, not on it.
- **Today's desktop hero fails on bright art:** the worst pixel behind "Borat" is 2.3:1 (Times Square billboards), and Barbie is 3.1. C fixes it with a stronger desktop scrim: `linear-gradient(to top, bg 0%, bg/92% 30%, bg/80% 60%, bg/50% 100%)` in place of today's `…90% 30%, 40% 65%, 10% 100%`. The art still shows at the top (`31-C-01-barbie-1280`).
- **Faces in the lower third** (`04`): with the 4:3 crop, the faces sit above the band; the band covers only legs and floor. A backdrop with faces in the bottom 15% would have them under the band's scrim, still visible but darkened. That's the same trade-off as on the grid.

## 2. Recommendation: C for the detail page and the card

- It keeps what you liked (the big, full-bleed image) and removes the competition: **one image per screen on a phone.**
- The main action becomes the biggest control: a full-width strip, 44px tall, with "Watchlist" in words.
- The Trailer band is the grid's treatment, so "the bottom of the picture plays the trailer" holds on the grid, the card and the detail page.
- Every one of the 10 samples stays readable. The worst band is 6.5:1, and the stronger desktop scrim fixes a contrast failure that exists today.
- **Costs:**
  - The card no longer shows the poster you tapped (it's right behind the card).
  - A title with no backdrop falls back to a poster-led layout, so it looks different from the others (`09`).
  - Phones scroll a little further to reach the overview (the image is about 290px tall).

**A stays as the fallback** for any card or page without a backdrop, and as the comparison.

## 3. Build spec: C

### 3.1 Shared
- `PosterStrip` gets `variant="wide"` (§1.3). The grid keeps the current strip.
- Extract the band from `PosterCard` into `TrailerBand` (`height` 36 | 44, `onClick`, `aria-label="Watch the trailer for {title}"`). Use it on the grid poster, the backdrop hero, the desktop poster and the card hero. The scrim and label stay fixed black/white because they sit on art.
- The image and the band are separate siblings: the image isn't a link or button. Only the band plays the trailer.

### 3.2 Detail page (`DetailHero`, `DetailEntryActions`, `MovieWatchlistAction`, `TVWatchlistAction`, `app/movie/[id]`, `app/tv/[id]`)
- `DetailHero` gets `strip?: ReactNode` (rendered after `meta`) and `onTrailer` (for the band); `actions` keeps Share or "Sign in to add".
- **Phone:** `sm:hidden` image block `relative aspect-[4/3]` with `<Image fill sizes="100vw" priority className="object-cover">` and `TrailerBand h=44`. The ambient layer is the same `src` (it's cached), `-z-20 blur-[36px] saturate-[1.15] scale-125 opacity-70`, with the scrim in §1.1. The small poster is `hidden sm:block`.
- **≥640:** today's backdrop with the stronger scrim (§1.5). The poster is `sm:w-56 lg:w-72`, with `TrailerBand h=44`.
- **No backdrop:** on a phone, the poster (`w-[184px]`, centred, `rounded-card`, 36px band) on `FALLBACK`; desktop is unchanged apart from the band.
- Strip: `DetailEntryActions` renders `PosterStrip variant="wide"` (loading = disabled strip, failed = "Couldn't load your lists. Retry" in its place). Signed out: no strip, the band still shows, and "Sign in to add" stays in the actions row.
- `TrailerButton`, `DetailRating` and `WatchlistButton` leave the hero; delete them if nothing else uses them.

### 3.3 Card (`MovieDetailModal`, `TVShowDetailModal`, `CardActions`, the credits routes)
- The routes add `backdrop_path` to the JSON.
- Body: hero (§1.4), then `CardActions` returns the wide strip and the note row (one `useEntryActions` feeds both); then tagline, overview, credits; then the rest as today. The poster + meta row goes away (or becomes A's layout when there's no backdrop).
- Trailer: the band opens `TrailerModal` (state in the modal).

### 3.4 Note row (C and A) (`NoteLine`, and "Not for me" in `CardActions`)

- `✎` → Lucide `Pencil`, `⊘` → Lucide `Ban`, both `size={16} strokeWidth={2} aria-hidden="true"`.
- "Add a note": `text-accent-text` → **`text-muted hover:text-text`** (same as "Not for me" today). Purple now means "on your watchlist" only.
- The same rule for the two other purple links in this row: the saved note's "Edit" and "Show again" become `text-muted underline underline-offset-4 hover:text-text`.
- Height stays `h-11` (44px targets). The saved-note box is unchanged.

### 3.5 Tokens
No new tokens. The stronger desktop scrim and the phone ambient layer use `--color-bg` through `color-mix`, as `DetailHero` already does.

## 4. Accessibility (Vercel Web Interface Guidelines), C
- **Tap targets:** strip cells 74 × 44 at 390 (Watchlist 136 × 44); band full width × 44 on the hero and card, and 288 × 44 on the desktop poster. No exceptions: C meets the 44px aim everywhere, unlike A.
- Rating `role="group"` "Your rating for {title}", `aria-pressed` on each rating and Watchlist. Watchlist's visible text is its accessible name (WCAG 2.5.3), with the full sentence in `title`. The band has `aria-label="Watch the trailer for {title}"`. Images: the hero image and the ambient layer are `alt=""` (decorative; the title is the `h1`), and the poster keeps `alt="{title} poster"`.
- Focus: inset `outline-focus` on strip cells, an inset white outline on the band. Phone tab order: band, 👎, 👍, ♥, Watchlist, Share.
- Contrast: §1.5. Selected states are filled and coloured; `+` becomes `✓` plus "On watchlist", so colour is never the only signal.
- Reduced motion: no new motion. The blur is static.

## 5. Direction A (kept for comparison)

### A. Build spec

#### A.1 Shared piece: the poster with its band and strip

Today the band lives inside `PosterCard` and the strip in `PosterActions.tsx`. Extract them so three places can use them:

- **`PosterFrame`** (new, `components/ui/PosterFrame.tsx`): the poster box (`relative aspect-[2/3] bg-surface-2`, `rounded-t-card` when a strip follows, otherwise `rounded-card`), the image (or today's title fallback when there's no poster), the trailer band (today's markup and classes from `PosterCard`, unchanged), and a `strip` slot under it. Wrapper: `flex flex-col rounded-card shadow-card`. Props: `posterUrl`, `title`, `sizes`, `onTrailer?`, `strip?: ReactNode`, `children?` (the grid's link and chip), `className` (width).
- `PosterCard` switches to it with no visual change (its existing tests and the grid screenshots are the check).
- `PosterStrip` gets an optional `iconSize` (default 20; the detail hero passes 22 at `lg`).
- **The poster is not a link or button in the card or on the detail page.** It's already "the details". Image `alt=""` in the card (the title is in the header); the detail hero keeps `alt="{title} poster"`.

#### A.2 Card (`CardActions`, `MovieDetailModal`, `TVShowDetailModal`)

Layout (both modals, same change):

```
phone (<640)                              desktop (≥640, the card is 672 wide)
┌──────────────┐  "tagline"               ┌────────────────┐  "tagline"
│   poster     │  Director                │    poster      │  Overview, 3–5 lines …
│              │  David Zucker            │                │  Director  David Zucker
│ ▷ Trailer    │  Writers                 │  ▷ Trailer     │  Writers   …
├──┬──┬──┬─────┤  …                       ├───┬───┬───┬────┤
│👎│👍│♥ │ +   │                          │👎 │👍 │♥  │ +  │
└──┴──┴──┴─────┘                          └───┴───┴───┴────┘
✎ Add a note   ⊘ Not for me               ✎ Add a note   ⊘ Not for me
Overview …                                Where to watch …
```

- Top row: `grid grid-cols-[156px_minmax(0,1fr)] gap-x-4 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-x-5 items-start`.
  - Column 1: `PosterFrame` (`sizes="200px"`, `w300` art as today) with `onTrailer` and `strip={<PosterStrip … />}`.
  - Column 2: tagline (as today), the overview **only from `sm`**, then credits. On phones each credit is label above value (`flex-col gap-0 mb-2`), because the column is 146px wide.
  - Overview on phones: below the note row, full width. **Render it once** and place it with grid (`col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-1`, or grid areas), not twice with `hidden`/`sm:hidden`, so screen readers don't read it twice.
- Then the note row (`NoteLine`), `mt-1`, full width, then Where to watch etc. as today.
- **Remove** from `CardActions`: the `DetailRating` + `WatchlistButton` row and the full-width `TrailerButton`. `CardActions` now returns the strip (for the poster's slot) and the note row; one `useEntryActions` feeds both, so the strip and "Not for me" never disagree. Mirror `PosterActions`' handlers: `onRate={(v) => rate(nextRating(current, v))}` with `toast.error("Couldn't save your rating")`, and `onToggleWatchlist={() => setQueue(!entry?.inQueue)}`.
- Trailer: the band opens `TrailerModal` (hold its `open` state in the modal, as `TrailerButton` does today). The band shows whenever the card used to show the Trailer button.
- Header (title, Share, close): unchanged.

**States**
- **My lists loading:** the poster and band render straight away; the strip is `PosterStrip disabled` (nothing selected, `opacity-60`, `aria-disabled`). This replaces today's `SkeletonBlock h-12`, so nothing jumps when it loads.
- **My lists failed:** strip stays disabled; today's "Couldn't load your lists. Retry" line goes where the note row would be.
- **Details loading:** today's skeleton already is poster-left + lines-right; make its poster `w-[156px] sm:w-[200px]` with a 44px strip block under it, so it matches.
- **No poster:** `PosterFrame`'s title fallback (as on the grid). The band and strip still show.
- **Rated:** "Not for me" hides, as today (`11-A-…`). **Hidden:** "Hidden from your picks · Show again", as today.
- **Long title / long credits:** the header truncates as today; credits wrap in column 2.

#### A.4 Detail page (`DetailHero`, `DetailEntryActions`, `MovieWatchlistAction`, `TVWatchlistAction`, `app/movie/[id]`, `app/tv/[id]`)

- The hero poster becomes a `PosterFrame`: widths `w-40 sm:w-48 lg:w-60` (160 / 192 / 240; today 128 / 192 / 240), with the band (`onTrailer`) and, when signed in, the strip.
- `DetailHero` gets a `posterStrip?: ReactNode` prop and an `onTrailer`/trailer slot. `DetailEntryActions` renders the strip there (loading = disabled strip; failed = today's "Couldn't load your lists. Retry" in the actions row).
- The actions row keeps **Share** (`heroSecondaryButton`, unchanged). The `TrailerButton`, `DetailRating` and `WatchlistButton` leave the row.
- **Signed out:** no strip (poster fully rounded), the band still shows, and "Sign in to add" stays in the actions row as today.
- On desktop the hero is `items-end`, so the strip's bottom lines up with the Share button (`15-A-detail-1280`).
- After this, `DetailRating` and `WatchlistButton` have no users. Delete them and their tests (`DetailRating.test.tsx`).

#### A.5 Tokens and classes

No new tokens. Everything uses what #237 added or what's already there: `bg-surface-2`, `text-muted`, `text-text`, `text-like`, `text-love`, `bg-accent`, `rounded-card`, `shadow-card`, `outline-focus`. The band's black scrim and white label are fixed colours because they sit on the art (as on the grid).

### A. Accessibility check (Vercel Web Interface Guidelines)

- **Tap targets (A):** strip cells in the card 39 × 44 (390) and 50 × 44 (desktop); on the detail page 40 × 44 (390), 48 × 44 (`sm`), 60 × 44 (`lg`). Band 156–240 × 36. Note row 44px tall. All clear WCAG 2.5.8 (24px). **Rules knowingly bent:** 44px width at 390 in the card (39px) and on the phone detail page (40px), and the band's 36px height. These are the same exceptions you accepted for the grid in #237.
- **Tap targets (B):** rating cells 46 × 48 (390) / 52 × 48, Watchlist ≥ 132 × 48. No exceptions.
- Icon-only buttons have `aria-label` (as `PosterStrip` and the band already do); icons are `aria-hidden`. Rating group `role="group"` with "Your rating for {title}"; `aria-pressed` on rating and Watchlist.
- **Focus:** the strip's inset `focus-visible` outline in `--color-focus`, the band's inset white outline. Card tab order: Share, Close, Trailer band, 👎, 👍, ♥, +, Add a note, Not for me, then the rest of the card. The sticky card header must not cover a focused strip button when the card scrolls (it's below the header at the top of the card, so it doesn't today).
- `touch-action: manipulation` on the strip (already in `PosterStrip`). Toasts are `aria-live`.
- Colour is never the only signal: a selected icon is also filled, and `+` becomes `✓`.
- Contrast: `text-muted` on the card surface is already used for "Not for me" and passes the contrast test in `lib/contrast.test.ts` in both themes. No new colour pairs.
- Reduced motion: the strip's press scale is already off under `prefers-reduced-motion`.


## Not changing
The card header (title, Share, close), Where to watch, cast, More like this, the grid's strip, the detail page's title, meta, tagline, overview and credits (C only moves the strip above the tagline), and toasts and their copy. In C, the desktop backdrop image stays as it is; only its scrim gets stronger (§1.5).

