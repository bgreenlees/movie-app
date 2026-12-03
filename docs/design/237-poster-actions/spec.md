# #237: Rate and add to Watchlist under every poster, trailer below

Issue #237, revised after the owner's feedback on PR #238. Builds on #218 (`docs/design/218-rate-or-queue/spec.md`).

**Decided by the owner:**
- **Direction (c), the strip attached to the poster.**
- 2 posters across on phones.
- On watchlist is a **solid purple** button.
- Blue = liked, red heart = loved, using **Lucide** icons.
- **"Queue" becomes "Watchlist"** everywhere, with the empty-watchlist copy in §6.
- The same order in the card and on the detail page.
- "Add a note" and "Not for me" stay in the card.
- The corner rating badge goes.

**Still open:** where the **Trailer** button goes (§4: 1a, 1b, compact 4 or 4). Options 2 (corner chip) and 3 (title line) were ruled out last round: the chip clashed with the Rewatch chip, and option 3 clashed with the title link.

The images are real screenshots of the local app (dev login, Playwright) at 390×844, 360×780 and 1280×900. The "after" images restyle the live Discover page in the browser with the app's tokens, the two proposed colour tokens, and the icon set below. **The yellow tags are notes. Don't build them.**

| | Image |
|---|---|
| Today | `01-before-grid-{390,360,1280}`, `02-before-card-*`, `03-before-detail-*` |
| 1a: translucent dark band on the poster (**recommended**) | `20-trailer-1a-scrim-{390,360,1280}`, light `20-…-{390,1280}-light` |
| 1b: translucent purple band on the poster | `21-trailer-1b-purple-{390,360,1280}` |
| 4 compact: short second row of the strip | `22-trailer-4c-compact-row-{390,360,1280}` |
| 4: full second row of the strip (last round's pick) | `23-trailer-4-full-row-{390,360,1280}` |
| Card (the same for every trailer option) | `30-card-{390,1280}`, light `30-card-390-light` |
| Detail page (the same for every trailer option) | `31-detail-{390,1280}`, light `31-detail-390-light` |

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
| **On watchlist** | + becomes ✓ | purple | the whole cell fills `bg-accent`, with a white ✓ (owner decision) |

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
| white ✓ on `accent` `#7c3aed` | 5.7:1 | |

Add both tokens to `app/globals.css` in all three places: the `@theme` block, `[data-theme="light"]`, and the `prefers-color-scheme: light` block, which must stay identical.

## 4. Where the Trailer goes (owner to choose)

All options keep the word **"Trailer"** next to the ▶. Heights are measured on the mocks, per card, against today's card at the same column width (poster + caption only; 309.5px at 390).

```
1a dark band            1b purple band          4 compact               4 full
[  poster      ]        [  poster      ]        [  poster      ]        [  poster      ]
[░▷ Trailer░░░░]        [▓▷ Trailer▓▓▓▓]        [ ▽  △  ♡  +   ]        [ ▽  △  ♡  +   ]
[ ▽  △  ♡  +   ]        [ ▽  △  ♡  +   ]        [  ▷ Trailer   ] 32px   [  ▷ Trailer   ] 44px
```

| | 1a dark band | 1b purple band | 4 compact row | 4 full row |
|---|---|---|---|---|
| Card height vs today (390 / 360 / 1280) | **+44 / +44 / +44** (the strip only) | +44 / +44 / +44 | +78 / +78 / +78 | +88 / +88 / +88 |
| Trailer tap area | 173 × 36 (390), 158 × 36 (360) | same | 173 × 44 hit (32 visible + 12 below) | 173 × 44 |
| Art visible under it | **yes**, darkened | barely (it must be 90% opaque, see below) | n/a | n/a |
| "Trailer" label contrast, worst case (pure white art) | **7.3:1** | 4.8:1 at 90% opacity, **4.0:1 (fails AA) at 80%** | uses the text token | uses the text token |
| Clash with purple = on watchlist | none | **yes**: a purple band sits right above the purple ✓ cell (*Clayface*, *Resident Evil* in `21-…-390`) | none | none |
| Mis-tap vs info | some (see below) | some | none | none |

### 1a: translucent dark band (recommended)
- **What it is:** a 36px band across the bottom of the poster with "▷ Trailer" in white, bold, 13px. Behind it is a black scrim: `linear-gradient(to top, rgb(0 0 0/.72) 0, rgb(0 0 0/.66) 36px, transparent 72px)`. The scrim is there so the label stays readable on any art, not as decoration. It continues the dark gradient the poster already has today (`PosterCard`'s `bg-[linear-gradient(to_top,rgb(0_0_0/0.7),transparent_45%)]`).
- **A clear edge:** a 1px `rgb(255 255 255/.22)` line along the top of the band, so you can see where "trailer" stops and "info" starts.
- **Art:** you can still see it through the band. On *Wicker*, the title lettering is darkened but readable, and the light *Dune* poster keeps its image.
- **Why 36px:** that's the shortest height where the label has breathing room and the tap target clears WCAG's 24px with margin. Going to 44px would cover 8px more art. 36px is under our 44px aim, which is a rule knowingly bent. The hit area is exactly the visible band: it doesn't extend upward, because that would steal poster area without showing it.
- **Mis-tap vs info:** the band is the bottom 14% of the poster (36 of 260px at 390), and the rest is info. A tap aimed at the bottom edge of the poster can start the trailer. That opens the trailer window, which closes with one tap or Esc, so a mis-tap costs a moment and changes no data.
- **Full width or partial?** Full width. A band that only covers part of the width would leave a dead zone that looks like the band but opens info, which is more confusing than one clear edge.
- **Theme:** the band is on the art, so it stays dark in light theme too (`20-…-light`).

### 1b: translucent purple band
- Same size and edge, filled with `--color-accent` at 90%.
- **Contrast forces it nearly solid:** at 80% the white label fails AA on light art (4.0:1). At 90% it passes (4.8:1), but by then you hardly see the art.
- **It clashes with the watchlist:** purple means "on your watchlist", and here a purple band sits on every poster, right above the solid purple ✓ cell. You'd have to make the band a different colour, which is 1a, or give the watchlist a new colour, which undoes your decision. **Not recommended.**

### 4 compact vs 4 full
- **Compact:** the row is 32px high, and its tap area extends 12px down into the gap above the title (`pt-3` instead of `pt-2.5`), so the target is still 44px. It saves 10px per card compared with 4 full.
- **What compact can't do:** go any shorter. Below a 32px row, the 12px extension would run into the title link (§4a).

### Recommendation: 1a
- It's the shortest option. It adds only the strip (+44px), 34–44px less per card than either version of 4.
- It keeps the art visible.
- It has the best label contrast.
- It doesn't overload purple.
- The cost is a 36px tap target on the poster, with some chance of starting a trailer when you meant to open info.

If you'd rather have zero mis-taps, choose **4 compact**.

### 4a. Getting to a title's info

**Today:** a tap on the poster opens the info card. On desktop, a hover zoom and a pointer cursor hint at that. Cmd- or ctrl-click opens the full page in a new tab.

**Is "tap the poster" enough? Yes, with one small addition: make the title open the info card too.**
- Poster = details is the convention in every film app people already use (Netflix, Letterboxd, JustWatch).
- Now that nothing else sits on the poster in options 3 and 4, the whole poster is one clear target.
- The title is the other place people tap for "tell me more". Make the `h3` title a second `<Link>` to the same place, with the same click handler. Give it `hover:underline underline-offset-4` and the same `aria-label`, but `tabIndex={-1}`, so keyboard users don't tab to two links that go to the same place.

**Per option:**
1. **Band:** the band is a sibling button on top of the poster link, not nested inside it. Tapping the band plays the trailer; tapping anywhere above it opens info. **Risk:** the lower poster is a natural place to tap, and that would now play a video. That's why I don't recommend it. The title link helps, but it doesn't remove the risk.
2. **Chip:** the chip's 44px hit area takes a 44 × 80px corner of the poster from the info tap, and it's easy to hit by accident when you scroll with a thumb near the edge. The title link works normally.
3. **Title line:** the title link and the Trailer button sit 2px apart vertically, so the Trailer's 44px hit area would overlap the title. Either the Trailer's target shrinks to its visible 28px (above WCAG's 24px minimum, but well under our 44px aim), or the title can't be a link. **That conflict is the main reason against option 3.**
4. **Second strip row:** no overlap anywhere. Poster = info, title = info, row 1 = your marks, row 2 = trailer. Each area does one thing.

## 5. Build spec (direction c, trailer option 1a; differences for 4 compact noted)

### Grid (decided)
`lib/posterGrid.ts`: `grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 sm:gap-4`. Drop `min-[360px]:grid-cols-3`. The loading skeletons share it.

### PosterCard
1. **Poster:** as today, minus the ▶, +/✓ and rating badge. Keep the top-left chip (Rewatch, now with an icon) and the TV progress bar. In (c), change `rounded-card` to `rounded-t-card` on the poster box and its link.
2. **Action row** (directly under the poster): `grid grid-cols-4 h-11 rounded-b-card bg-surface-2 touch-manipulation`.
   - Rating: three `<button>`s inside a `<div role="group" aria-label="Your rating for {title}">`, which spans 3 columns (`col-span-3 grid grid-cols-3`). Each is `flex items-center justify-center text-muted hover:text-text transition-[color,transform] duration-150 active:[&>svg]:scale-[0.88] motion-reduce:transition-none`, with `aria-pressed` and `aria-label` "Didn't like" / "Like" / "Love". Selected classes: `text-text` / `text-like` / `text-love`, with a filled icon.
   - Watchlist: `<button aria-pressed aria-label="Add {title} to your watchlist" | "Remove {title} from your watchlist">`, with the same `title` text for mouse users. On: **`bg-accent text-white`** (solid purple cell) and the `check` icon. Without a trailer it's the tray's last cell, so it also takes `rounded-br-card`.
   - Focus: `focus-visible:outline-2 focus-visible:-outline-offset-[3px] outline-focus` (inset, so the tray doesn't clip it).
3. **Trailer band (1a)**, a sibling of the poster `<Link>` inside the poster box, not nested in it: `absolute inset-x-0 bottom-0 z-[1] h-9 inline-flex items-center justify-center gap-1.5 border-t border-white/20 text-[13px] font-bold text-white`. Its scrim is a `before:` layer: `before:absolute before:inset-x-0 before:bottom-0 before:h-[72px] before:-z-[1] before:pointer-events-none before:bg-[linear-gradient(to_top,rgb(0_0_0/0.72)_0,rgb(0_0_0/0.66)_36px,transparent_72px)]`. Use a 14px `play` icon and "Trailer", with `aria-label="Watch the trailer for {title}"`. Focus: `focus-visible:outline-2 focus-visible:-outline-offset-2 outline-white`. Leave the band out when there's no `onTrailer`. The scrim colours are fixed black and white, not theme tokens, because they sit on the art (the same rule as today's poster gradient).
   - *If 4 compact is chosen instead:* add a `col-span-4 h-8 relative border-t border-border rounded-b-card text-[13px] font-semibold text-muted hover:text-text` row to the tray, with `after:absolute after:inset-x-0 after:top-0 after:-bottom-3` for the 44px hit area, and make the caption `pt-3`.
4. **Caption** (`pt-2.5`): the title becomes a second link to the info card (§4a). The meta line is unchanged.

Props: replace `rating` + `onList` with `entry?: CardEntry | null` and use `useEntryActions` (as the card does). Discover (`search/page.tsx`) has to start passing it: today its grid shows no rating or watchlist state at all (`01-before-grid-*`).

### Behaviour
- Rate: one tap saves (optimistic). Tapping the filled icon clears it. A rating never touches the watchlist. Rating a title on your watchlist shows the #218 toast, renamed: "Saved. Watched it?" + **"Remove from watchlist"**.
- Watchlist: one tap toggles it. Toast **"Added to your watchlist"** + Undo. Off: **"Removed from your watchlist"** + Undo (with a note: "Removed from your watchlist, with your note").
- Tapping the poster opens the card, where the note and "Not for me" live.
- Pages that drop titles when they change (Rate, My Movies Watchlist tab): keep the poster in place with its new state until the next load.

### States
- **Your lists still loading:** the row renders with nothing selected, buttons `aria-disabled` + `opacity-60`, so nothing jumps and no tap can save early.
- **Save failed:** restore the previous state. `toast.error`: "Couldn't save your rating" / "Couldn't update your watchlist".
- **Missing poster, long titles:** unchanged.

### Card (`CardActions`, `30-card-c-*`) and detail page (`DetailEntryActions`, movie/tv pages, `31-detail-c-*`)
- **Order everywhere:** rating group, then Watchlist, then Trailer (then Share on the detail page). In the card, Trailer moves to its own full-width row below, labelled at every width.
- `DetailRating`: icons, not emoji, at 22px. Selected state is the colour plus the filled icon, as on the poster. **Drop the `bg-text text-bg` white fill**, because it's colour without meaning.
- `QueueButton`, renamed `WatchlistButton`:
  - Off: `heroSecondaryButton`, `plus` icon, "Watchlist".
  - On: **solid purple** (`heroPrimaryColors`: `bg-accent text-white`), `check` icon, "On watchlist". This matches the poster cell.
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
- **Tap targets** (measured on the mocks): Trailer band (1a) 173 × 36 (390) and 158 × 36 (360), above WCAG's 24px but under our 44px aim (rule knowingly bent). 4 compact would give 44. Rating and watchlist buttons: 390: **43 × 44** each; 360: **39.5 × 44**; 1280: 40.6 × 44 (mouse). Every button clears WCAG 2.5.8 (24px). Width is under our 44px aim at 360 by 4.5px; there's no gap between targets, but each is 39px+, so mis-taps between neighbours are unlikely. **Rule knowingly bent:** 44px width at 360 (39.5px).
- Icon-only buttons all have `aria-label`, and icons are `aria-hidden`. Rating and watchlist use `aria-pressed`. The rating group has `role="group"` and a label.
- Focus: visible `:focus-visible` outline in `--color-focus`, inset so the tray doesn't clip it (`1280` shots, 6th poster). Tab order: poster link, 👎, 👍, ♥, +, Trailer. The title link is `tabIndex={-1}`, because it goes to the same place as the poster.
- Pressed: the icon scales to 0.88 (transform only, 150ms, off under `prefers-reduced-motion`).
- `touch-action: manipulation` on the row. Toasts are `aria-live` (react-hot-toast).
- Colour is never the only signal: a selected icon is also filled, and the watchlist icon changes shape (+ → ✓).

## Not changing
Poster art, hover zoom, caption, grid gaps, the card header (Share, close), the note line, and the detail page's Share button.
