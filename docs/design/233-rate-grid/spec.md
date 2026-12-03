# #233: Rate page as a grid

Guide from the owner: **judge every choice by ratings per minute.** Builds on #221 / #230 (today's one-at-a-time page). Nothing outside `/rate` changes.

Images: `01-before-rate-{390,360,1280}` are real screenshots of today's page (dev login, dark). `10`–`18` are screenshots of `prototype.html`, a standalone page using the real tokens and `POSTER_GRID` rules and real titles from `/api/rate/queue`. Open the prototype in a browser to tap through it (`?demo=1` pre-fills some ratings, `?state=loading|more|moreerr|error|end`). The header and tab bar in the mocks are stand-ins; they don't change. The "SEEN" chips on the first three titles are demo data.

| Screen | Image |
|---|---|
| Today | `01-before-rate-390/360/1280` |
| Fresh grid | `10-after-first-390`, `18-after-first-1280` |
| Mid-session (rated, queued) | `11-after-rating-390`, `12-after-rating-360`, `13-after-rating-1280` |
| Loading / loading more / error / end | `14-…`, `15-…`, `16-…`, `17-…` (all 390) |

## Why this is faster
Today every title costs one tap, and most are "Haven't seen". In the grid, **an unknown title costs zero taps** (scroll past it) and a known one costs one. About 9 titles are visible per phone screen (3 across × 3 rows), so the eye does the filtering.

## Layout
- Container `mx-auto max-w-7xl px-4 pt-4 lg:px-8 lg:pt-6`, same as the other poster pages. Grid: `POSTER_GRID` (`lib/posterGrid.ts`) unchanged: 2 across under 360px, 3 from 360, `auto-fill minmax(150px)` from 640 (7 across at 1280).
- **Sticky top bar** (`sticky top-0 z-30 bg-bg/95 backdrop-blur border-b border-border`): `h1.text-h1` "Rate" (22px on phone) on the left, the counter on the right (`text-meta text-muted`, `aria-live="polite"`), and a 3px progress line (`bg-border`, fill `bg-accent`) along its bottom. It stays put so the counter is always visible while scrolling. On lg, if the navbar is sticky, offset `top` by its height (the worker should check).
- Remove the fixed action dock and the page's 190px bottom padding. Bottom padding is the tab bar's, as on other pages.
- Counter copy: "Rate 10 for better picks" → "**3 rated** · 7 more for better picks" → "**12 rated** · picks are sharper". Target stays `RATINGS_TARGET`. "Rated" counts this session's ratings, as today.

## The card
Poster → rating row → caption. The row sits directly under the poster so a thumb lands on it without crossing text.

- **Poster:** as `PosterCard` today (link opens the card modal for "what is this?", `rounded-card`, bottom scrim). Top-left chip **SEEN** (the existing `statusChip` style) on titles from the user's own "seen, not rated" list; those come first from the API, so the chip explains why they're at the top. Dropped from the grid: the "Because you loved Heat" eyebrow and the overview (the modal has both).
- **Queue:** the existing bottom-right poster control (32px circle, 44px tap area via `::before`). White **+** = not queued, purple **✓** = queued. **Change from `PosterCard`:** here it toggles the queue directly (optimistic, no modal) and never touches the rating. It costs nothing in rating speed, because it's a separate target on the poster, not in the rating row. Label `Queue: {title}` / `Queued: {title}`, `aria-pressed`.
- **Rating row** (new, `rate`): `grid grid-cols-3 h-12 mt-1.5 rounded-control border border-border bg-surface-2 overflow-hidden`, buttons divided by `border-l border-border`, each button full cell, 20px emoji: 👎 · 👍 · ♥ (same order and glyphs as `DetailRating` / today's Rate page). `aria-label` "Didn't like" / "Liked" / "Loved" and `title` for hover. The row is `role="group" aria-label="Rate {title}"`. **No gaps between the three buttons**, so there are no dead zones between them.
- **Caption:** title `text-[13px] font-bold truncate`, then "2014 · Movie" `text-[13px] text-muted`.

### Tap size (owner trade-off)
At 390 each button is about 37×48 (36×48 at 360). Height is above the 44px rule; width is below it. Reasons for accepting: three across is what the issue asked for, the three buttons are flush and distinct emoji, and a wrong tap is fixed with one tap (below). 2 across would give 55px-wide buttons but show 6 titles a screen instead of 9, which is slower overall. Under 360px the existing grid goes to 2 across, so those phones get the wide buttons.

## What a rated poster looks like
Same slot, no layout shift (`11-after-rating-390`):
- The chosen button fills `bg-text text-bg` (the selected look from `DetailRating`); the other two drop to `opacity-35`.
- The poster image drops to `opacity-50`, so rated titles recede and the unrated ones stand out when scanning.
- Rated titles **stay in place** and stay tappable.

## Changing your mind, and Undo
**Tap the filled button again to clear the rating; tap another button to change it.** That is the undo, so there's **no Undo line, no toast** (both cost a look and a tap per title). The "Seen, not rated" rows clear back to unrated; new rows are deleted (same calls as today's `undoCall`). A failed save puts the row back as it was and toasts "Couldn't save your rating for {title}" (same wording as today).

Today's keyboard shortcuts (1/2/3, Space, Q, U) go away: there is no "current title" any more. Keyboard users Tab through the rating rows (6 stops per card would be a lot, so each row is **one tab stop with arrow keys** moving between 👎 👍 ♥ and Space/Enter selecting; the Queue control is its own stop).

## Titles you haven't seen
- No per-title "Haven't seen" button. Not touching a title is the answer.
- **Problem:** with nothing recorded, the same popular titles reappear every visit. **Recommended:** when the next page loads, send the previous pages' still-unrated titles that **did not come from the user's own list** to `/api/rate/skip` (needs a batch endpoint, see tasks). Own "Seen, not rated" titles are never auto-skipped, because skipping hides them from the Rate page for good. Skips only hide a title from Rate; it can still be rated from anywhere else.

## Loading more
- **Infinite scroll**: a sentinel (`IntersectionObserver`, `rootMargin: 150% 0px`) fetches the next page about 1.5 screens before the end, so there is rarely a wait. The visible "Load more" button stays as the fallback (keyboard, no IntersectionObserver) and is the same button the sentinel triggers.
- **Page size:** `PAGE_SIZE` 20 → **30** in `lib/rateQueue.ts` (multiple of 3, 2 and 6, so phone rows never end ragged; one TMDB call budget stays the same, see the file's cap comment). `SEEDS_PER_PAGE` may need a bump so a page still fills.
- Loading more: a row of 3 skeleton cards under the grid (`15-after-loading-more-390`), `skeleton bg-surface-2`.
- Failed page: inline "Couldn't load more titles" + Try again (`moreerr`), grid stays.
- End: "That's everything for now" + "See your picks" → `/what-to-watch` (`17-after-end-390`).
- Keep `loading="lazy"` for off-screen posters. No virtualisation needed for a normal session (a few hundred cards).

## States
- **Loading** (`14-after-loading-390`): 12 skeleton cards with the row and caption shape; counter bar shows the nudge copy.
- **Empty** (nothing to rate at all): same as the #218 spec, `EmptyState` "You've rated everything we can think of" + "See your picks".
- **Error** (`16-after-error-390`): `ErrorState` "Couldn't load titles to rate" + Retry.
- **Long titles:** one line, truncated, full title in `title=` and in the group's `aria-label`. **Missing poster:** the title as text in the poster area, as `PosterCard` does.

## Accessibility
- Rating row buttons are `aria-pressed`; group labelled with the title; emoji `aria-hidden`.
- Counter is a polite live region. Focus stays on the button just pressed (the list re-renders in place; don't remount the card).
- Contrast: selected `bg-text text-bg` and `text-accent-text` are existing pairs; dimmed buttons are decoration, the state is carried by the filled button.
- `prefers-reduced-motion`: no skeleton pulse, no opacity transition.

## API / build notes
- `GET /api/rate/queue`: works as is. Bigger page (`PAGE_SIZE` 30) recommended.
- Ratings and queue: today's `rateCall` / `queueCall` / `undoCall` in `lib/ratePage.ts`. Rating alone = seen, not queued, as today. Queue toggle uses the normal list write.
- `/api/rate/skip`: add a **batch** body (`items: [{mediaType, tmdbId}]`, cap 100) for the auto-skip. Existing single call stays.
- Remove from the page: the single-title view, the action dock, keyboard shortcut handler, prefetch-at-5 logic. `PosterCard` gets either a queue-toggle prop and a slot for the rating row, or the page composes its own card from `POSTER_CONTROL` styles; the worker picks the smaller diff.

## Tokens and components
`POSTER_GRID`, `PosterCard` styles, `EmptyState`, `ErrorState`, `SkeletonBlock`, `rounded-control`, `rounded-card`, `rounded-chip`, `bg-surface-2`, `bg-text text-bg`, `border-border`, `text-muted`, `text-accent-text`, `text-h1`, `text-meta`. **No new tokens.** New patterns, small and local: the three-button rating row under a poster, and the sticky counter bar.
