# #237: Rate and add to Watchlist under every poster, trailer below

Issue #237, revised after the owner's feedback on PR #238. Builds on #218 (`docs/design/218-rate-or-queue/spec.md`).

**Decided by the owner:** 2 posters across on phones (old option B); the same order in the card and on the detail page; "Add a note" and "Not for me" stay in the card; the corner rating badge goes; **"Queue" becomes "Watchlist"** everywhere; flat monochrome icons, with colour only where it carries meaning (a loved title gets a red heart).

**Still open:** which of the three directions below (a, b, c) to build, and whether to add an icon library.

The images are real screenshots of the local app (dev login, Playwright) at 390×844, 360×780 and 1280×900. The "after" images restyle the live Discover page in the browser with the app's tokens, the two proposed colour tokens, and the icon set below. **The yellow tags are notes. Don't build them.**

| | Image |
|---|---|
| Today | `01-before-grid-{390,360,1280}`, `02-before-card-*`, `03-before-detail-*` |
| (a) One bar | `10-dir-a-bar-{390,360,1280}` |
| (b) Four circles | `11-dir-b-circles-{390,360,1280}` |
| (c) Tray on the poster (**recommended**) | `12-dir-c-tray-{390,360,1280}`, light theme `13-dir-c-tray-{390,1280}-light` |
| Card, direction c | `30-card-c-{390,1280}`, light `30-card-c-390-light` |
| Detail page, direction c | `31-detail-c-{390,1280}` |

The first row of each 1280 shot shows every state, left to right: **resting · loved · on watchlist · liked + on watchlist · didn't like · keyboard focus (on 👍) · pressed (on ♥)**. The phone shots show the first four.

---

## 1. Design pass (frontend-design skill: plan, critique, revise)

**Plan.** The subject is a personal film diary. You make a snap judgement on a poster, so the controls should behave like a quick mark in the margin, not a form. Palette: the Cinema dark tokens, plus two meaning colours (§3). Type: unchanged (Lato UI). Layout: the poster is the hero, the four marks belong to it, and the trailer is a footnote.

**Critique of the first round (A/B in the earlier commit) against the skill's "generated" tells:**
| Tell | Where it showed | Change |
|---|---|---|
| Emoji as UI icons (three different art styles: yellow 3-D thumbs, a text ♥, a stroked +) | every poster | One stroked icon family (§2) |
| Identical rounded boxes, box inside box | a 3-button pill next to a separate square, under a rounded poster, above a rounded trailer box | (c) removes every box: the icons sit on one tray that is part of the poster |
| One radius on everything | poster 12, pill 10, square 10, trailer 10 | Radius only where an object ends: the poster card (12). Controls inside it have none, and focus rings are square-ish insets |
| Decorative colour / fills that don't mean anything | "selected" was a white fill whatever you picked | Colour appears only with meaning: red = loved, blue = liked, purple = on your watchlist (§3) |
| Every control shouting equally | the trailer was a full bordered button, as loud as the rating | Trailer is a quiet text button in `text-muted` |

**Revised and re-checked:** after the change, each direction still passes the tap-target and contrast checks in §5.

## 2. Icons: one family

The app has no icon set today. `ThumbRating.tsx` mixes a filled Material thumb with a Heroicons heart, `PosterCard` and `TrailerButton` each draw their own ▶, and `components/detail/icons.tsx` has a separate +/✓.

The mocks use **Lucide** geometry: a 24px grid, 2px stroke, round caps and joins. The icons are `thumbs-down`, `thumbs-up`, `heart`, `plus`, `check` and `play`. At rest each is an outline; when selected, the same path is filled (`fill="currentColor"`). Shown at 20px on posters and 22px in the card and on the detail page.

**Owner decision: how to get them.**
- **Recommended: add `lucide-react`.** It's one maintained family, so every future icon (share, note, ban, search) matches without anyone hand-drawing it. Each icon is imported separately, so only the ones we use are shipped. The ISC licence is permissive. Use: `<ThumbsUp size={20} strokeWidth={2} aria-hidden />`, and pass `fill="currentColor"` for the selected state.
- Alternative: copy these six paths into `components/ui/icons.tsx` (keeping Lucide's ISC notice). No new dependency, but the next icon has to be copied by hand and checked against the family.

Either way, remove the old drawings: `ThumbRating`'s paths, `PosterCard`'s ▶ and +/✓, `TrailerButton`'s ▶, and `detail/icons.tsx`'s Plus/Check. Also update `rewatchChip` in `lib/ratedList.ts`, which still uses emoji ("Rewatch ♥"): make it "Rewatch" plus the same icon at 12px in its colour.

## 3. Colour: flat, and only for meaning

At rest, every icon is outlined in `text-muted`. Colour appears only for a state, and each colour means one thing everywhere: on the grid, in the card and on the detail page.

| State | Icon | Colour | Token |
|---|---|---|---|
| Resting (any) | outline | `--color-muted` | existing |
| **Loved** | heart, filled | red | **new `--color-love`**: dark `#fb7185`, light `#e11d48` |
| **Liked** | thumb up, filled | blue | **new `--color-like`**: dark `#38bdf8`, light `#0369a1` |
| **Didn't like** | thumb down, filled | no hue (`--color-text`: white in dark, near-black in light) | existing |
| **On watchlist** | + becomes ✓ | purple | (a)/(b): `bg-accent` + white ✓ · (c): ✓ in `--color-accent-text` |

The other icons keep their resting look when one is selected: only the chosen one changes, so you can see what you picked at a glance.

**Why these choices**
- **Two new tokens, not existing ones:** `--color-danger` is already red, and `--color-success` is already green, but they mean "error" and "it worked". Reusing them would give one colour two meanings.
- **Blue for Like, not green:** green would sit next to `success` and amber next to `warning`. Blue is the common "liked" colour, and no other token in the app uses it.
- **No hue for "didn't like":** it's a "no", not an error, so it gets no colour. Filled versus outlined is enough to show you picked it. This also keeps red for love only.
- **Purple stays "on your list"** (design D2), so it isn't used for anything else on a poster.

**Contrast** (WCAG 1.4.11 asks for at least 3:1 on icons):
| | on `bg` | on `surface-2` / light `surface-2` |
|---|---|---|
| love, dark `#fb7185` | 7.3:1 | 6.1:1 |
| like, dark `#38bdf8` | 9.2:1 | 7.6:1 |
| love, light `#e11d48` | 4.4:1 | 4.0:1 |
| like, light `#0369a1` | 5.5:1 | 5.0:1 |
| ✓ `accent-text` (dark `#c4b5fd`, light `#6d28d9`) | 10.6:1 / 6.6:1 | 8.8:1 / 6.0:1 |
| white ✓ on `accent` `#7c3aed` | 5.7:1 | |

Add both tokens to `app/globals.css` in all three places: the `@theme` block, `[data-theme="light"]`, and the `prefers-color-scheme: light` block, which must stay identical.

## 4. The three directions

All three use the same icons, colours, order (👎 👍 ♥ +), sizes and trailer. They differ only in what holds the four buttons.

```
(a) one bar               (b) four circles          (c) tray on the poster
[    poster    ]          [    poster    ]          [    poster    ]
┌──┬──┬──┬──┐             ( ) ( ) ( ) ( )           │ ▽   △   ♡   + │  ← same card, no boxes
└──┴──┴──┴──┘                                       └────────────────┘
▷ Trailer                 ▷ Trailer                 ▷ Trailer
Title / meta              Title / meta              Title / meta
```

**(a) One bar** (`10-…`). A single `rounded-control border border-border bg-surface-2` bar of four equal segments with 1px `border-border` dividers. Watchlist on: that segment fills with `bg-accent`, white ✓.
*For:* clearly one control, so it reads as cohesive. *Against:* it's still a bordered box under a rounded poster (box under box), and the purple segment is the loudest thing on the poster.

**(b) Four circles** (`11-…`). Four equal 38px `rounded-full bg-surface-2` circles with no border, spread evenly (each button is a quarter of the width, 44px tall). Watchlist on: the circle fills `bg-accent`, white ✓.
*For:* echoes today's round poster controls, and is the most obviously "buttons". *Against:* four separate blobs are busier, and at 360 the circles are only 1.5px apart.

**(c) Tray on the poster — recommended** (`12-…`, `13-…`). The poster's bottom corners become square, and a `bg-surface-2 rounded-b-card` tray continues the card below it. The four icons sit on the tray with no boxes of their own. Watchlist on: ✓ in `text-accent-text`.
*For:* the poster and its marks become one object, and there are no boxes inside boxes. It's the calmest grid, so the colours stand out when something is picked. *Against:* "on watchlist" is quieter here (a purple tick, not a purple fill). If testing shows people miss it, use (b)'s purple fill on the tray cell only.

**Trailer, all directions:** a quiet text button, left-aligned under the row: `inline-flex h-9 items-center gap-1.5 -ml-1 px-1 text-[13px] font-semibold text-muted hover:text-text`, a 14px `play` outline icon, and the word "Trailer". A 44px hit area comes from `relative before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']`. It appears only when `onTrailer` is passed.

## 5. Build spec (direction c)

### Grid (decided)
`lib/posterGrid.ts`: `grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 sm:gap-4`. Drop `min-[360px]:grid-cols-3`. The loading skeletons share it.

### PosterCard
1. **Poster:** as today, minus the ▶, +/✓ and rating badge. Keep the top-left chip (Rewatch, now with an icon) and the TV progress bar. In (c), change `rounded-card` to `rounded-t-card` on the poster box and its link.
2. **Action row** (directly under the poster): `grid grid-cols-4 h-11 rounded-b-card bg-surface-2 touch-manipulation`.
   - Rating: three `<button>`s inside a `<div role="group" aria-label="Your rating for {title}">`, which spans 3 columns (`col-span-3 grid grid-cols-3`). Each is `flex items-center justify-center text-muted hover:text-text transition-[color,transform] duration-150 active:[&>svg]:scale-[0.88] motion-reduce:transition-none`, with `aria-pressed` and `aria-label` "Didn't like" / "Like" / "Love". Selected classes: `text-text` / `text-like` / `text-love`, with a filled icon.
   - Watchlist: `<button aria-pressed aria-label="Add {title} to your watchlist" | "Remove {title} from your watchlist">`, with the same `title` text for mouse users. On: `text-accent-text` and the `check` icon.
   - Focus: `focus-visible:outline-2 focus-visible:-outline-offset-[3px] outline-focus` (inset, so the tray doesn't clip it).
3. **Trailer** (§4).
4. **Caption**: unchanged.

Props: replace `rating` + `onList` with `entry?: CardEntry | null` and use `useEntryActions` (as the card does). Discover (`search/page.tsx`) has to start passing it: today its grid shows no rating or watchlist state at all (`01-before-grid-*`).

### Behaviour
- Rate: one tap saves (optimistic). Tapping the filled icon clears it. A rating never touches the watchlist. Rating a title on your watchlist shows the #218 toast, renamed: "Saved. Watched it?" + **"Remove from watchlist"**.
- Watchlist: one tap toggles it. Toast **"Added to your watchlist"** + Undo. Off: **"Removed from your watchlist"** + Undo (with a note: "Removed from your watchlist, with your note").
- Tapping the poster opens the card, where the note and "Not for me" live.
- Pages that drop titles on change (Rate, My Movies Watchlist tab): keep the poster in place with its new state until the next load.

### States
- **Your lists still loading:** the row renders with nothing selected, buttons `aria-disabled` + `opacity-60`, so nothing jumps and no tap can save early.
- **Save failed:** restore the previous state. `toast.error`: "Couldn't save your rating" / "Couldn't update your watchlist".
- **Missing poster, long titles:** unchanged.

### Card (`CardActions`, `30-card-c-*`) and detail page (`DetailEntryActions`, movie/tv pages, `31-detail-c-*`)
- **Order everywhere:** rating group, then Watchlist, then Trailer (then Share on the detail page). In the card, Trailer moves to its own full-width row below, labelled at every width.
- `DetailRating`: icons, not emoji, at 22px. Selected state is the colour plus the filled icon, as on the poster. **Drop the `bg-text text-bg` white fill**, because it's colour without meaning.
- `QueueButton`, renamed `WatchlistButton`:
  - Off: `heroSecondaryButton`, `plus` icon, "Watchlist".
  - On: `heroSecondaryButton`, `check` icon in `text-accent-text`, "On watchlist".
  - Off is no longer the purple primary button. Purple means "on your list", so it shouldn't also mean "press me".
  - Labels: aria and `title` "Add {title} to your watchlist" / "Remove {title} from your watchlist".

## 6. Rename "Queue" to "Watchlist": every user-facing place today

From `grep -rn "[Qq]ueue" app components lib` (code identifiers like `inQueue` and `?list=queue` can stay; only text people see or hear changes):

| File | Today | New |
|---|---|---|
| `components/detail/QueueButton.tsx:40` | "Queue" / "Queued" | "Watchlist" / "On watchlist" |
| `components/detail/QueueButton.tsx:29` | title "Add {t} to your queue" / "Take {t} off your queue" | "Add {t} to your watchlist" / "Remove {t} from your watchlist" |
| `components/detail/useEntryActions.tsx:141` | "Couldn't add it to your queue" / "Couldn't take it off your queue" | "Couldn't add it to your watchlist" / "Couldn't remove it from your watchlist" |
| `components/detail/useEntryActions.tsx:156` | "Take it off your queue" | "Remove from watchlist" |
| `lib/detailRating.ts:162` | "Removed from your queue[, with your note]" | "Removed from your watchlist[, with your note]" |
| `app/(main)/watchlist/page.tsx:138` | tab "Queue" | "Watchlist" (tabs: **Watchlist \| Rated**) |
| `app/(main)/watchlist/page.tsx:155-156` | "Nothing queued" / "Add titles with + Queue on any poster card." | "Your watchlist is empty" / "Tap + under any poster to add it." |
| `app/(main)/tv/watching/page.tsx:64` | tab "Queue" | "Watchlist" (tabs: **Watching \| Watchlist \| Rated**) |
| `app/(main)/tv/watching/page.tsx:75-76` | "Nothing queued" / "Add shows with + Queue on any poster card." | "Your watchlist is empty" / "Tap + under any poster to add a show." |
| `components/movies/MovieDetailModal.tsx:572`, `components/tv/TVShowDetailModal.tsx:648` | title "In your queue" | "On your watchlist" |
| `lib/ratedList.ts:20` (comment, and the chip it describes) | "the Queue tab" | "the Watchlist tab" |
| Tests asserting these strings (`*.test.ts[x]`) | | update with the copy |

The worker should re-run the grep after building and confirm no "queue" text is left in the UI.

## 6a. Accessibility check (Vercel Web Interface Guidelines)
- **Tap targets** (measured on the mocks): 390: **43 × 44** each; 360: **39.5 × 44**; 1280: 40.6 × 44 (mouse). Every button clears WCAG 2.5.8 (24px). Width is under our 44px aim at 360 by 4.5px; there's no gap between targets, but each is 39px+, so mis-taps between neighbours are unlikely. **Rule knowingly bent:** 44px width at 360 (39.5px).
- Icon-only buttons all have `aria-label`, and icons are `aria-hidden`. Rating and watchlist use `aria-pressed`. The rating group has `role="group"` and a label.
- Focus: visible `:focus-visible` outline in `--color-focus`, inset so the tray doesn't clip it (`1280` shots, 6th poster). Tab order: poster link, 👎, 👍, ♥, +, Trailer.
- Pressed: the icon scales to 0.88 (transform only, 150ms, off under `prefers-reduced-motion`).
- `touch-action: manipulation` on the row. Toasts are `aria-live` (react-hot-toast).
- Colour is never the only signal: a selected icon is also filled, and the watchlist icon changes shape (+ → ✓).

## Not changing
Poster art, hover zoom, caption, grid gaps, the card header (Share, close), the note line, and the detail page's Share button.
