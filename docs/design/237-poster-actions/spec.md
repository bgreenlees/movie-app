# #237: Rate and queue under every poster, trailer below

Issue #237. Builds on #218 (`docs/design/218-rate-or-queue/spec.md`), which gave the card and the detail page their thumbs and the "+ Queue" toggle. This changes **only** the poster's own controls, plus the button order in the card and on the detail page.

The images are real screenshots of the local app (dev login, dark theme, Playwright) at 390×844, 360×780 and 1280×900. The "after" images were made by restyling the live Discover page in the browser with the app's own tokens. **The yellow tags are notes for you. Don't build them.**

| | Today | After |
|---|---|---|
| Grid (Discover) | `01-before-grid-{390,360,1280}` | A: `10-after-A-grid-{390,360,1280}`, toast: `11-after-A-queued-toast-390` · B: `20-after-B-grid-{390,360}` |
| Poster card (opens on tap) | `02-before-card-{390,1280}` | `30-after-card-{390,1280}` |
| Detail page | `03-before-detail-{390,1280}` | `31-after-detail-{390,1280}` |

In every "after" grid, the 2nd poster is **rated** (♥ filled) and the 3rd is **queued** (purple ✓).

## What's wrong today (from the screenshots)
- **▶ on the poster** looks like "play the film". It only plays a trailer.
- **+ on the poster** doesn't say what it adds to. It opens the card.
- **Rating needs two taps** (open the card, then rate). There's no rating on the grid at all.
- The order differs: the card is `▶ · 👎👍♥ · + Queue`, the detail page is `+ Queue · 👎👍♥ · Trailer · Share`.
- Discover's grid doesn't show your rating or queue state at all (the rated and queued titles in `01-` look like any other). The other grids pass `rating` and `onList`, but each in its own way.

## Option A: the owner's layout, as drawn

```
[        poster        ]       nothing on the poster itself any more
[ 👎 ][ 👍 ][ ♥ ][ + ]        rate + queue, always visible
[      ▶ Trailer       ]
Title
2010 · Movie
```

`10-after-A-grid-*`. Applies to `PosterCard` everywhere it's used: Discover/Search, New Releases, What to Watch, TV, My Movies, My TV, Rate, and Watch together (`PairCard` wraps `PosterCard`).

### Layout (inside `PosterCard`, `<article>` gap stays `gap-2.5` above the caption)
1. **Poster:** unchanged, minus its controls. Remove the bottom-left ▶, the bottom-right + / ✓ and the top-right rating badge: the row below now shows all three. Keep the top-left status chip (`REWATCH ♥` on Queue) and the TV progress bar.
2. **Action row**, right under the poster (`mt-1.5`, so 6px): `grid grid-cols-[3fr_1fr] gap-1 h-11`.
   - **Rating group**, `role="group" aria-label="Your rating for {title}"`: one box, `flex rounded-control border border-border bg-surface-2 p-px`. Three buttons, `flex-1 min-w-0 rounded-[8px] text-[16px] sm:text-[18px] leading-none`, emoji 👎 👍 ♥ (same glyphs and order as `DetailRating`). `hover:bg-surface`. **Selected: `bg-text text-bg`** (the filled look `DetailRating` already uses), `aria-pressed="true"`.
   - **Queue button**, its own box: `rounded-control border border-border bg-surface-2 text-text`, `PlusIcon` at 16px. **Queued: `bg-accent border-accent text-white`, `CheckIcon`** (purple still means only "on your list", design D2). `aria-pressed`, `aria-label="Add {title} to your queue"` / `"Take {title} off your queue"`, and `title` with the same text for mouse users.
3. **Trailer button**, `mt-1.5`: `h-9 w-full rounded-control border border-border text-[13px] font-bold text-text inline-flex items-center justify-center gap-1.5 hover:bg-surface-2`, a 12px ▶ (`aria-hidden`) and the word **"Trailer"**. `aria-label="Watch the trailer for {title}"`. Give it the poster controls' 44px hit area: `relative before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']`. Quiet on purpose: outline only, so the rating row reads first. Shown only when the page passes `onTrailer` (as today); without it there's no empty gap.
4. **Caption** (title, meta, progress, `children`): unchanged, now after the trailer.
- **Why the buttons sit right under the poster** (owner's order, kept): every card in a grid row has the same poster height, so the action rows line up across the row even when captions or "why" lines differ in length. The thumbs also sit right next to the image you're judging.

### Sizes this gives (measured on the mock)
| Width | Column | Each thumb | Queue | Trailer |
|---|---|---|---|---|
| 1280 | 162px | 38 × 40 | 40 × 44 | 162 × 36 |
| 390 | 111px | **25.5 × 40** | 27 × 44 | 111 × 36 |
| 360 | 101px | **23 × 40** | 24 × 44 | 101 × 36 |

### Behaviour
- **Rate:** one tap saves straight away (optimistic, as on the card). Tapping the filled thumb clears it. A rating never touches the queue. Use the existing `useEntryActions` (`rate`, `setQueue`) so the grid, card and detail page share one code path. Rating a **queued** title shows the #218 toast ("Saved. Watched it?" + "Take it off your queue").
- **Queue:** one tap toggles it, no menu. Toast **"Added to your queue"** with **Undo** (`11-after-A-queued-toast-390`). Taking it off: "Removed from your queue" + Undo (#218 §3). The toast is how the + explains itself the first time.
- **Tapping the poster** opens the card, as today. That's where "Add a note" and "Not for me" stay: both are rare, and they need more room than a 111px column.
- **Pages that drop titles** when they change (Rate page, My Movies Queue tab): keep the poster in place, with its new state, until the user leaves or refreshes. Don't make it vanish under the thumb. (Today `onChange` refreshes when the card closes; from the grid, refresh on the next page load instead.)
- **State per poster:** every page passes my row for each title (`CardEntry`: id, `rating`, `inQueue`). Replace today's `rating` + `onList` props with one `entry?: CardEntry | null` prop. Discover (`search/page.tsx`) needs to start passing it.

### States
- **My lists still loading:** the row shows at once with nothing filled, buttons `aria-disabled` and `opacity-60`, so the grid doesn't jump. A tap can't save before we know whether a row exists (the same reason `DetailEntryActions` waits).
- **Save fails:** put the old fill back, toast.error "Couldn't save your rating" / "Couldn't update your queue".
- **Signed out** (public pages, if any show posters): no action row; the trailer button stays.
- **Missing poster / long titles:** unchanged (title in the poster box; caption truncates).
- **Light theme:** every colour is a token, so it follows the theme. The purple queued button uses `bg-accent text-white`, fine in both.

## Option B: same layout, 2 across on phones

`20-after-B-grid-{390,360}`. Everything in A, plus one change: in `lib/posterGrid.ts`, phones get **2 columns up to 640px** (`grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]`, dropping `min-[360px]:grid-cols-3`). From 640px up nothing changes.

**Why B exists (the rule A breaks):** at 3 across, a phone column is 101–111px, and four buttons get **23–27px each**.
- Our own rule (designer brief and every earlier spec): tap targets at least **44px**. A gives 25px at 390.
- **WCAG 2.2 "Target size (minimum)", 2.5.8 (AA): 24 × 24px.** At 360 (a common Android width, the issue asks for it) A's thumbs are **23px wide with no gap between them**, so A fails AA there.
- Vercel guidelines, Touch & Interaction: the tap should do what you meant. 👎 sits 25px from 👍, and a wrong thumb silently teaches the recommendations the opposite of what you think.

B gives **41 × 40** at 390 and **37 × 40** at 360: not quite 44 wide, but well past 24, and a thumb-width apart.
**Cost:** you see 4 posters per phone screen instead of 6 (the posters are bigger). Every grid page changes on phones, including the loading skeletons (they share `POSTER_GRID_CLASS`).

**My recommendation: B on phones.** The point of this change is that rating is quick and obvious. On a 25px target it's quick but easy to get wrong. On desktop A and B are the same.

## The card and the detail page: same order everywhere

Yes, use one order: **rate, then queue, then trailer** (then share where there is one). People learn where the thumbs are once.

- **Card** (`CardActions`, `30-after-card-*`): row 1 `[👎 👍 ♥] [+ Queue]` (`DetailRating compact` then `QueueButton`, same size classes as today). Row 2: **Trailer**, labelled at every width (`heroButtonBase heroSecondaryColors w-full mt-2`, drop `labelClassName="hidden sm:inline"`). Then the note line with "Add a note" and "Not for me", unchanged.
- **Detail page** (`app/movie/[id]/page.tsx`, `app/tv/[id]/page.tsx`, `DetailEntryActions`, `31-after-detail-*`): `DetailRating` first, then `QueueButton`, then Trailer and Share as today. That's a swap of two elements in `DetailEntryActions`'s `Loaded`; the hero wraps (`flex-wrap gap-3`) as today, so at 390 Trailer and Share drop to a second line, as in the shot.

## Accessibility (checked against the Vercel Web Interface Guidelines)
- Icon-only buttons all have `aria-label`; emoji and icons are `aria-hidden`. Thumbs use `aria-pressed`; the queue uses `aria-pressed`.
- Focus: `focus-visible:outline-2 outline-offset-2 outline-focus` on every new button (the global focus style). Tab order per poster: poster link, 👎, 👍, ♥, queue, trailer.
- Toasts are `aria-live="polite"` (react-hot-toast does this).
- `touch-action: manipulation` on the row, so a quick second tap isn't eaten as a double-tap zoom.
- Rule knowingly broken: **44px tap targets in width**, in A on phones (25px) and B (37–41px). Heights are 40–44px.

## Not changing
Poster image, hover zoom, caption, status chip, progress bar, grid gaps, the card's header Share icon, the note line, and the detail page's Trailer and Share buttons.
