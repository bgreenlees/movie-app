# #245: The title card and detail page, in the poster strip's family

Issue #245. Builds on #237 (`docs/design/237-poster-actions/spec.md`), whose decisions all stand: flat Lucide icons, colour only for meaning (red heart = loved, blue thumb = liked, solid purple = on your watchlist), "Watchlist" wording, and the trailer band on the poster.

The images are real screenshots of the local app (dev login, Playwright, main at #242) at 390×844 and 1280×900, in dark and light. The "after" images restyle the live card and detail page in the browser using the app's tokens and Lucide icons. **The yellow tags are notes. Don't build them.** The round "N" in the bottom-left corner is the Next.js dev badge, not part of the app.

| | Image |
|---|---|
| Today | `02-before-card-{390,1280}[-light]`, `03-before-detail-{390,1280}[-light]` |
| **A: the poster you tapped (recommended)** | card `10-A-card-390`, `11-A-card-390-loved-on-watchlist`, `12-A-card-1280`, `13-A-card-390-light`; detail `14-A-detail-390`, `15-A-detail-1280`, `16-A-detail-1280-light-loved` |
| B: one joined bar | card `20-B-card-390`, `21-B-…-loved-on-watchlist`, `22-B-card-1280`, `23-B-card-390-light`; detail `24-B-detail-390`, `25-B-detail-1280`, `26-B-detail-1280-light-loved` |

Each direction is shown resting (nothing picked) and **loved + on watchlist** (the red heart and the solid purple cell).

## What's wrong today, and how each direction fixes it

| Problem (owner) | A: the poster you tapped | B: one joined bar |
|---|---|---|
| 1. Rating and "+ Watchlist" are two boxes with empty space beside them | The grid's strip itself, `[ 👎 👍 ♥ + ]`, attached under the poster | One bar `[ 👎 👍 ♥ │ + Watchlist ]` filling the width: one surface, one border, a hairline between rating and Watchlist |
| 2. Trailer is the loudest thing | The trailer band on the poster, exactly as on the grid | A quiet muted text button ("▷ Trailer"), in a row with the note and "Not for me" |
| 3. ✎ and ⊘ are text symbols, and "Add a note" is purple | Lucide `Pencil` and `Ban` at 16px, both in `text-muted` | Same |
| 4. The poster is small and below the buttons | The poster comes first, at the top left, with its band and strip: the card opens looking like the poster you tapped | The poster moves to the top left; the bar sits beside it (desktop) or just under it (phone) |

## 1. Design pass (frontend-design skill)

**Plan.** The card is a closer look at the poster you just tapped, so it should open on that same object: the same art, the same band, the same strip. The text around it (tagline, overview, credits) is supporting detail. Palette and type are unchanged (Cinema dark tokens, Lato). One memorable thing per screen: the poster. Everything else is quiet.

**Critique of today's card against the skill's "generated" tells:**

| Tell | Where it shows | Fix |
|---|---|---|
| Identical rounded boxes side by side | rating box + Watchlist box + Trailer box, all `rounded-control`, all `bg-surface-2` with a border | A: none of these boxes remain; the strip belongs to the poster. B: one bar instead of three boxes |
| Every control shouting equally | Trailer is a full-width bold button, the widest thing in the card | A: the band. B: a muted text button |
| Colour without meaning | "Add a note" in `text-accent-text`, which now reads as "on your watchlist" | Muted grey; purple stays for "on your watchlist" only |
| Mixed icon families | ✎ and ⊘ are text glyphs next to Lucide thumbs | Lucide `Pencil`, `Ban` |

**Mirror check (remove one accessory):** an earlier pass of A also added the Watchlist word under the strip. It was cut: the grid already teaches `+`, and the word made the poster column taller than the text beside it.

## 2. Recommendation: A

- **It's literally the same object as the grid.** The worker reuses `PosterStrip` and the band from `PosterCard` instead of styling a look-alike, so the card, the detail page and the grid can't drift apart again.
- **It fixes point 4 the most directly:** the poster is the first and largest thing in the card.
- **Phones get rating above the fold on the detail page** (`14-A-detail-390`): today the rating and Watchlist sit below the overview and credits, off the first screen (`03-before-detail-390`).
- **The trailer works the same way everywhere:** tap the bottom of the poster.

**Its costs:**
- On a 390 phone, the card's strip cells are **39 × 44px** (the poster is 156px wide). That's the same as the grid at 360px, which you already accepted, but under our 44px aim.
- The card's text starts lower on phones: the overview moves from beside the poster to under it, about 90px further down.
- The detail page's action row is left with just **Share**.
- The Watchlist control in the card has no word, only `+` / `✓`, as on the grid. The tooltip and screen-reader label still say "Add … to your watchlist".

**Choose B instead if** you want the word "Watchlist" visible and bigger targets (46–52px wide), and you're happy for the card to have a control that isn't on the grid.

## 3. Build spec: A

### 3.1 Shared piece: the poster with its band and strip

Today the band lives inside `PosterCard` and the strip in `PosterActions.tsx`. Extract them so three places can use them:

- **`PosterFrame`** (new, `components/ui/PosterFrame.tsx`): the poster box (`relative aspect-[2/3] bg-surface-2`, `rounded-t-card` when a strip follows, otherwise `rounded-card`), the image (or today's title fallback when there's no poster), the trailer band (today's markup and classes from `PosterCard`, unchanged), and a `strip` slot under it. Wrapper: `flex flex-col rounded-card shadow-card`. Props: `posterUrl`, `title`, `sizes`, `onTrailer?`, `strip?: ReactNode`, `children?` (the grid's link and chip), `className` (width).
- `PosterCard` switches to it with no visual change (its existing tests and the grid screenshots are the check).
- `PosterStrip` gets an optional `iconSize` (default 20; the detail hero passes 22 at `lg`).
- **The poster is not a link or button in the card or on the detail page.** It's already "the details". Image `alt=""` in the card (the title is in the header); the detail hero keeps `alt="{title} poster"`.

### 3.2 Card (`CardActions`, `MovieDetailModal`, `TVShowDetailModal`)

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

### 3.3 Note row (`NoteLine`, and "Not for me" in `CardActions`)

- `✎` → Lucide `Pencil`, `⊘` → Lucide `Ban`, both `size={16} strokeWidth={2} aria-hidden="true"`.
- "Add a note": `text-accent-text` → **`text-muted hover:text-text`** (same as "Not for me" today). Purple now means "on your watchlist" only.
- The same rule for the two other purple links in this row: the saved note's "Edit" and "Show again" become `text-muted underline underline-offset-4 hover:text-text`.
- Height stays `h-11` (44px targets). The saved-note box is unchanged.

### 3.4 Detail page (`DetailHero`, `DetailEntryActions`, `MovieWatchlistAction`, `TVWatchlistAction`, `app/movie/[id]`, `app/tv/[id]`)

- The hero poster becomes a `PosterFrame`: widths `w-40 sm:w-48 lg:w-60` (160 / 192 / 240; today 128 / 192 / 240), with the band (`onTrailer`) and, when signed in, the strip.
- `DetailHero` gets a `posterStrip?: ReactNode` prop and an `onTrailer`/trailer slot. `DetailEntryActions` renders the strip there (loading = disabled strip; failed = today's "Couldn't load your lists. Retry" in the actions row).
- The actions row keeps **Share** (`heroSecondaryButton`, unchanged). The `TrailerButton`, `DetailRating` and `WatchlistButton` leave the row.
- **Signed out:** no strip (poster fully rounded), the band still shows, and "Sign in to add" stays in the actions row as today.
- On desktop the hero is `items-end`, so the strip's bottom lines up with the Share button (`15-A-detail-1280`).
- After this, `DetailRating` and `WatchlistButton` have no users. Delete them and their tests (`DetailRating.test.tsx`), or keep `WatchlistButton` only if direction B is chosen.

### 3.5 Tokens and classes

No new tokens. Everything uses what #237 added or what's already there: `bg-surface-2`, `text-muted`, `text-text`, `text-like`, `text-love`, `bg-accent`, `rounded-card`, `shadow-card`, `outline-focus`. The band's black scrim and white label are fixed colours because they sit on the art (as on the grid).

## 4. Accessibility check (Vercel Web Interface Guidelines)

- **Tap targets (A):** strip cells in the card 39 × 44 (390) and 50 × 44 (desktop); on the detail page 40 × 44 (390), 48 × 44 (`sm`), 60 × 44 (`lg`). Band 156–240 × 36. Note row 44px tall. All clear WCAG 2.5.8 (24px). **Rules knowingly bent:** 44px width at 390 in the card (39px) and on the phone detail page (40px), and the band's 36px height. These are the same exceptions you accepted for the grid in #237.
- **Tap targets (B):** rating cells 46 × 48 (390) / 52 × 48, Watchlist ≥ 132 × 48. No exceptions.
- Icon-only buttons have `aria-label` (as `PosterStrip` and the band already do); icons are `aria-hidden`. Rating group `role="group"` with "Your rating for {title}"; `aria-pressed` on rating and Watchlist.
- **Focus:** the strip's inset `focus-visible` outline in `--color-focus`, the band's inset white outline. Card tab order: Share, Close, Trailer band, 👎, 👍, ♥, +, Add a note, Not for me, then the rest of the card. The sticky card header must not cover a focused strip button when the card scrolls (it's below the header at the top of the card, so it doesn't today).
- `touch-action: manipulation` on the strip (already in `PosterStrip`). Toasts are `aria-live`.
- Colour is never the only signal: a selected icon is also filled, and `+` becomes `✓`.
- Contrast: `text-muted` on the card surface is already used for "Not for me" and passes the contrast test in `lib/contrast.test.ts` in both themes. No new colour pairs.
- Reduced motion: the strip's press scale is already off under `prefers-reduced-motion`.

## 5. Direction B, in short (if chosen)

- **Bar:** `flex h-12 rounded-control border border-border bg-surface-2 overflow-hidden`. Three rating cells `w-[46px] sm:w-[52px]`, 22px icons, same colours as the strip. Watchlist cell `flex-1 min-w-[132px] border-l border-border`, `Plus` + "Watchlist" in `text-text`, or **solid `bg-accent text-white`** with `Check` + "On watchlist" (left border hidden).
- **Quiet row** under the bar: "▷ Trailer", "✎ Add a note", "⊘ Not for me", each `h-11 text-sm font-medium text-muted hover:text-text`, 16px Lucide icons.
- **Card:** poster `w-[104px] sm:w-[140px]` at the top left (plain, no band or strip). Desktop: bar, quiet row, tagline, overview and credits in the right column. Phone: tagline and credits beside the poster; bar, quiet row and overview below, full width.
- **Detail page:** the same bar at `h-11` in the actions row, then Trailer and Share as quiet text buttons (`h-11 px-3 text-[15px] font-bold text-muted hover:text-text`). The poster is unchanged.
- It's a new pattern (the grid has no labelled Watchlist cell), so the card and the grid would look related but not identical.

## Not changing
The card header (title, Share, close), Where to watch, cast, More like this, the grid and its strip, the detail page backdrop, title, meta, tagline, overview and credits, and toasts and their copy.
