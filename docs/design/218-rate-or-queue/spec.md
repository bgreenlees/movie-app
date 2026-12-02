# #218: Rate it or queue it, the screens

Spec: `docs/specs/rate-or-queue.md` (§7). This builds on the poster card from #184 / PR #190 **option D** (`Trailer · 👎 · 👍 · ♥ · + Add` on one row, Share in the header).

All images are real screenshots of the local app (dev login, dark theme, Playwright) at 390×844 (2×) and 1280×900. The "after" images were made by changing the live page's markup in the browser, using the app's own classes and tokens. **The yellow tags are annotations only. Don't build them.**

Owner defaults (2026-12-02) used throughout:
- Rating a queued title keeps it queued, and the toast offers "Take it off your queue".
- Rate is its own nav tab.
- "Seen, not rated" titles show on Rated with a "Rate it" prompt.

One recommendation per screen. Nothing here changes what recommendations read (spec §6).

| Screen | Today | After |
|---|---|---|
| My Movies, Queue tab | `01-before-movies-want-*` | `10-after-movies-queue-*`, empty: `14-after-empty-queue-390` |
| My Movies, Rated tab | `02-before-movies-watched-*` | `11-after-movies-rated-*`, empty: `15-after-empty-rated-*` |
| My TV | `03-…`, `04-before-tv-finished-*` | `12-after-tv-rated-*`, `13-after-tv-queue-390` |
| Poster card (modal) | `05-before-card-*` | `20-after-card-rated-queued-toast-*`, `21-after-card-unseen-*` |
| Detail page | `06-before-detail-*` | `30-after-detail-*` |
| Rate page (new) | none | `40-rate-first-390`, `41-rate-undo-*`, `42-rate-loading-390`, `43-rate-empty-*`, `44-rate-error-390`, `45-rate-narrow-360` |

---

## 1. Navigation: a sixth tab, "Rate"

- **Desktop** (`Navbar`): add `{ href: "/rate", label: "Rate", shortLabel: "Rate" }` to `NAV_LINKS` **after My TV**. It uses the same link styles as the other links.
- **Mobile** (`BottomTabBar`): add `/rate` to `TAB_HREFS` as the **last** tab, so it's six tabs. Icon: an outline thumbs-up, same 24px stroke style:
  `M7 11v9H4a1 1 0 01-1-1v-7a1 1 0 011-1h3zm0 0l4-8a2 2 0 012 2v4h5.5a2 2 0 012 2.3l-1.2 7A2 2 0 0117.3 20H7`.
- **Why last:** the five tabs people know stay where they are. The right edge is easy to reach with a thumb. Rate can be moved or dropped later without moving the others.
- **It fits:** at 390 each tab is 65px wide, and 60px at 360 (`45-rate-narrow-360`). The longest label, "Discover", needs about 46px at 11px. Update the comment in `navLinks.ts` ("five tabs share ~64px each at 320px"): at 320 six tabs get 53px each, which is still enough for "Discover".

## 2. Lists: Queue | Rated

### Shared changes (`/watchlist` and `/tv/watching`)
- **Segmented control:** keep today's control and its styles. Change only the labels and add a count: `Queue <span class="ml-1.5 font-medium text-muted">6</span>`. My Movies: **Queue | Rated**. My TV: **Watching | Queue | Rated** (Finished becomes Rated).
  - Counts come from the list responses. If they aren't cheap to get, drop them. They help, but they're optional.
- **Poster corner (all `PosterCard`s, every page):**
  - Bottom right: **✓ purple means queued** (`inQueue`), **+ white means not queued**. Today ✓ means "on any list", so on Rated, titles that aren't queued now show **+**. Tapping it opens the card, as in #190.
  - **Rating badge, top right:** a 26px round badge, `bg-bg/85`, 13px emoji (♥ / 👍 / 👎), with the same shadow as the other poster controls (`shadow-[0_1px_4px_rgba(0,0,0,0.5)]`), `right-2 top-2`. It shows on every poster the user has rated, not only on list pages. It's informational: no button, `aria-label="You rated it Love"` (or "Like" / "Didn't like") on a `span` with `role="img"`.
  - **Top-left chip:** drop "WANT", "SEEN ♥" and "Watching" on these tabs, because the tab already says it. The only chip left is **`REWATCH ♥`** (or 👍 / 👎) on the Queue tab, for a title that is queued **and** rated. It replaces the badge on that poster, so the two never overlap. At 390 a poster is 106px wide, and a chip plus a badge don't fit (I tried).
  - `lib/posterCard.ts`: replace `statusChip(status, rating)` with a chip from the flags. The Queue tab gets "Rewatch {icon}" when `rating`, else null. The TV Watching tab keeps today's progress bar and no chip. `isOnList` becomes `inQueue`.

### Queue tab (`10-after-movies-queue-*`, `13-after-tv-queue-390`)
- The same grid, ordered as today (newest first). Rated titles in the queue carry the Rewatch chip.
- **Empty** (`14-after-empty-queue-390`): `EmptyState` with icon 🎬, title "Nothing queued", body "Add titles with + Queue on any poster card.", action "Browse Discover" → `/search`.

### Rated tab (`11-after-movies-rated-*`, `12-after-tv-rated-*`)
- **Filter pills** under the segmented control, scrolling sideways on a phone: `All 10 · ♥ Loved 3 · 👍 Liked 3 · 👎 Didn't like 1 · Not rated 3`. One pill is selected at a time (`aria-pressed`), and "All" is the default. Pill: `h-9 rounded-full border border-border px-3.5 text-[13px] font-semibold`. Selected: `bg-text text-bg border-text`, the same selected look as `DetailRating`. The count is `font-medium text-muted`. Wrap the row in a 44px-tall container (`py-1`) so each tap target is 44px. Filtering happens on the page; there are no new API parameters. Hide a pill whose count is 0, except All.
  - **Why filter, not grouped sections:** on a phone, sections push 👎 and "Not rated" several screens down. A pill gets you to any group in one tap. "All" is already ordered by group, so it reads like sections anyway.
- **"All" order:** ♥, then 👍, then 👎. Within a group, newest rating first (`watchedAt`/`updatedAt` desc). After that comes a **"Seen, not rated" section:**
  - Header (`.mk-sec` in the mock): `mt-8 pt-6 border-t border-border`, `flex flex-wrap items-center justify-between gap-3`. Title `text-h2` "Seen, not rated" plus the count in `font-medium text-muted`. Body `text-meta text-muted` "You've seen these. A quick rating sharpens your picks." Button `heroSecondaryButton` "Rate them" → `/rate` (the Rate page shows these titles first; spec §5).
  - Then a second `POSTER_GRID` holding those titles. Under each caption, a **"Rate it 👎 👍 ♥"** text button: `h-11 -my-2 text-[13px] font-bold text-accent-text`, `aria-label="Rate {title}"`. It opens the poster card, where the thumbs are. The emoji are `aria-hidden`.
  - With the "Not rated" pill selected, only this section shows, without its divider.
- **Empty** (`15-after-empty-rated-*`): `EmptyState` with icon 👍, title "Nothing rated yet", body "Rate a few to sharpen your picks.", action "Rate some titles" → `/rate`. This is one of the Rate page's entry points.
- **TV Rated** is the same. A TV show that's rated and still queued (or Watching) shows on both tabs, like Game of Thrones in `12-…`.

### Loading and error
No change: `Skeleton` and `ErrorState` as today, with "Couldn't load your movies" / "Couldn't load your shows". The pills render only after the data loads, so their counts don't jump.

## 3. Poster card (modal), on top of #190 option D

`20-after-card-rated-queued-toast-*` (rated and queued), `21-after-card-unseen-*` (not seen, not queued).

```
[ ▶ ] [ 👎 👍 ♥ ] [ + Queue ]          ← #190 option D row; only the last button changes
  ✎ Add a note    ⊘ Not for me       ← "Not for me" only while unrated
```

- **Queue button**, replacing #190's "+ Add to Watchlist":
  - Off: `heroPrimaryButton`, **"+ Queue"**, `aria-pressed="false"`.
  - On: `heroSecondaryButton`, **"✓ Queued"**, `aria-pressed="true"`.
  - Size classes as in #190 (`min-w-0 flex-1 px-2 sm:flex-none sm:px-5`). The labels are short, so **the long/short label switch from #190 isn't needed**: "+ Queue" fits at 360 (#190 open question 1 goes away).
  - Tapping it toggles `inQueue` straight away (optimistic), with no menu. It never changes the rating.
- **Thumbs:** `DetailRating`, as in #190. Tapping sets the rating, and tapping the selected thumb clears it. A rating never touches the queue.
- **Toast after rating a queued title** (`20-…`): `toast((t) => …)` with "Saved. Watched it?" and a text button **"Take it off your queue"** (`font-bold text-accent`, 44px tall). The button PATCHes `{ inQueue: false }` and dismisses the toast. Lifetime: 6s. Show it only when the rating goes from none to set on a queued title, not when the rating is changed or cleared.
- **Taking an unseen title off the queue** deletes its row (spec §3). The toast says **"Removed from your queue"** with an **Undo** button. If the title had a note: **"Removed from your queue, with your note"** and Undo. Undo re-creates the row (queue and note).
- **"Not for me":** a quiet text button on the note line, right of "Add a note": `inline-flex h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted`, glyph ⊘ (`aria-hidden`). It shows only while the title is **unrated**: once you've rated it, the rating already says what you thought.
  - Tapping it sets `notForMe` (which clears the queue), closes the card, and toasts "Hidden from your picks", with Undo.
  - When it's already set (opened from search, say): the line reads "Hidden from your picks · Show again" in `text-muted`, and "+ Queue" still works (it clears `notForMe`).
  - **Why here:** it's a rare action, so it sits off the main row. It's next to the other "about me" action (the note), and it's where the + menu used to have it. This answers #190 open question 3 ("keep Not for me").
- **Share:** header icon, as in #190.

## 4. Detail page (`/movie/[id]`, `/tv/[id]`)

`30-after-detail-*`. Only the watchlist button changes:
- `MovieWatchlistAction` / `TVWatchlistAction`: the button becomes the same Queue toggle. Off: "+ Queue" (`heroPrimaryButton`, `PlusIcon`). On: "✓ Queued" (`heroSecondaryButton`, `CheckIcon`). No more `AddMovieModal` / `AddTVModal`. Signed out stays "Sign in to add".
- `DetailRating`, Trailer and Share are unchanged and stay in the same order. The rating toast works as on the card.
- "Not for me" isn't on the detail page. It's reachable from the card. Add it later if anyone misses it.
- Load the entry with one `GET` (by id, or `?list=` per spec §5) instead of today's three `?status=` calls. That's task 8 work, noted here only.

## 5. Rate page (`/rate`, new)

`40-rate-first-390`, `41-rate-undo-*`, `45-rate-narrow-360`.

### Layout
- Container: `mx-auto max-w-[920px] px-4 pt-5`, and `lg:px-8 lg:pt-10`.
- **Header row:** `h1.text-h1` "Rate" on the left. On the right, the counter `text-meta text-muted`, `aria-live="polite"`:
  - "Rate 10 for better picks" before the first rating.
  - "**3 rated** · 7 more for better picks" while under 10 (use `ratingsNudge`'s target if it differs).
  - "**12 rated**" from 10 up.
  - "Rated" counts this session's ratings.
- **Phone (below lg):** everything is centred.
  - Poster `w-[min(220px,52vw)] aspect-[2/3] rounded-card shadow-pop`.
  - Eyebrow `text-label uppercase text-accent-text`: **why this title is here**. "Seen, not rated" (source 1), "Because you loved Heat" / "Because you liked …" (source 2), "Popular" (source 3).
  - Title `font-display` 24px/1.15 bold. Meta `text-meta text-muted` "1977 · Movie".
- **Action dock (phone):** `fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))]`, sitting above the tab bar, `bg-bg border-t border-border px-4 pt-2 pb-3`. Give the page bottom padding equal to the dock's height.
  1. **Undo line** (only after a first action), `h-9 flex justify-between text-meta text-muted`: "✓ Toy Story · 👍" with a text button **Undo** (`font-bold text-accent-text`, 44px tall).
  2. **Rating row:** `grid grid-cols-3 gap-2`. Each button is `h-[60px] rounded-control border border-border bg-surface-2`, with a 24px emoji over a 12px `font-semibold text-muted` label: "Didn't like", "Liked", "Loved". These are the biggest targets on the page and the easiest to reach with a thumb.
  3. **Second row**, `flex gap-2 mt-2`: **"Haven't seen"** (`flex-1`, outline `border border-border h-11 font-bold`) and **"+ Queue"** (same style). "+ Queue" means "haven't seen it, but I want to". It queues the title and moves on (no skip row needed, since the title is now on a list).
- **Desktop (lg+, `41-rate-undo-1280`):** two columns, `grid-cols-[280px_1fr] gap-10`.
  - Poster 280px on the left.
  - On the right: eyebrow, title `font-display text-display`, meta, the overview `text-body text-muted line-clamp-4 max-w-[560px]`, then the same controls inline (not fixed), `mt-6 max-w-[520px]`, rating buttons 64px.
  - Keyboard hints as `<kbd>` (`text-[11px] border border-border rounded px-1.5 text-muted`), shown only from lg up: **1 / 2 / 3** to rate, **Space** for Haven't seen, **Q** to queue, **U** to undo. The spec lists 1/2/3/Space; I added Q and U because both actions are on screen and they cost nothing. Drop them if you disagree.
  - Ignore the shortcuts while focus is in a text field.
- **Fits at 360×740** with no scrolling (`45-rate-narrow-360`).

### Behaviour
- Each tap saves and shows the next title **at once** (optimistic). If a save fails, toast "Couldn't save your rating for Toy Story", put that title back at the front, and keep the counter correct.
- **Undo** covers the last action only:
  - a rating: DELETE the new row, or clear the rating on an existing "seen, not rated" row;
  - a skip: `DELETE /api/rate/skip`;
  - a queue: remove it.

  Undo brings that title back on screen. The Undo line disappears after the next action replaces it, and doesn't time out.
- Pre-fetch the next page when 5 titles are left, so there's never a spinner between titles. Preload the next poster image.
- Movies and TV are mixed as the API returns them. The meta line says "Movie" or "TV".
- **Focus:** after each action, focus stays on the button you pressed, so keyboard users can keep going. Announce the new title through a visually hidden `aria-live="polite"` region: "Next: Star Wars, 1977 movie".

### States
- **Loading** (`42-rate-loading-390`): a `skeleton bg-surface-2` block in the poster's shape plus two text bars. The controls are shown but disabled (`opacity-45`, `aria-disabled`), so the layout doesn't jump.
- **Empty** (`43-rate-empty-*`): `EmptyState` with icon ✓, title "You've rated everything we can think of", body "Check back later. New titles show up as you watch more.", action "See your picks" → `/what-to-watch`. (The spec's copy, plus a next step.)
- **Error** (`44-rate-error-390`): `ErrorState`, title "Couldn't load titles to rate", with Retry.
- **Long titles:** the title wraps (no truncation), at most 3 lines, then `line-clamp-3`. The poster shrinks to `min(220px, 52vw)` and the dock stays fixed, so the buttons never move.
- **Missing poster:** the poster area shows the title, as `PosterCard` does.

### Entry points
- The nav tab.
- The Rated empty state: "Rate some titles".
- Rated → "Seen, not rated" → "Rate them".
- The onboarding finish: a link "Rate more on the Rate page".
- The Watch together "rate a few titles" nudge, which links to `/rate`.

## Accessibility
- Every new control is at least 44px tall: Rate page rating buttons 60–64px, filter pills 36px with a 44px row, "Rate it" 44px, toast buttons 44px.
- The Queue toggle and the filter pills use `aria-pressed`. The rating group on the Rate page is `role="group" aria-label="Your rating for {title}"`, with buttons labelled "Didn't like", "Liked" and "Loved".
- Emoji are `aria-hidden`, and the text labels carry the meaning. The poster rating badge has an `aria-label`.
- Contrast: `text-accent-text` on `bg` / `surface` passes AA (#190). `text-muted` on `surface-2` is the existing label style. The badge's emoji sits on `bg/85`, which reads on bright posters (Forrest Gump, The Office in `11-`, `12-`).
- Light theme: every colour is a token except the existing fixed white/purple poster controls, so it follows the theme. The toast keeps react-hot-toast's default white.

## Tokens and components
`PosterCard`, `POSTER_GRID`, `EmptyState`, `ErrorState`, `SkeletonBlock`, `DetailRating`, `heroPrimaryButton`, `heroSecondaryButton`, `PlusIcon`, `CheckIcon`, `text-h1`, `text-h2`, `text-label`, `text-meta`, `text-body`, `text-display`, `font-display`, `text-muted`, `text-accent-text`, `bg-surface-2`, `bg-bg`, `border-border`, `rounded-control`, `rounded-card`, `rounded-chip`, `shadow-pop`. **No new tokens.**

New patterns, small and local:
- **filter pill:** the first pill row in the app. Its selected state reuses `DetailRating`'s `bg-text text-bg`.
- **poster rating badge:** follows the poster-control style.
- **Rate action dock:** a fixed bar above the tab bar.
