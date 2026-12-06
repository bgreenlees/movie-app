# #256: a list view for search results (and other pages)

Design study. Docs only; no app code. Prototype: `prototype.html` (real tokens from `app/globals.css`, real TMDB data from the dev app). Today's screens: `10-` to `14-today-*`. Proposed: `20-` to `34-*`. Contact sheet: `30-contact-sheet-390*.jpg`.

## Recommendation (short)

1. **Add a Grid / List toggle, grid stays the default.** The posters are the app's identity (style guide rule 1); a list is for people who want to read names, years and blurbs.
2. **Build it once, as a `row` layout of the existing poster card**, not a second card family (rule 2). It reuses `PosterActions` (the same rate/Watchlist strip, same divider) and the same title sheet.
3. **One remembered choice for the whole app** (per device, `localStorage`), not per page. People who like lists like them everywhere.
4. **Phase 1: Discover/search, person and genre pages. Phase 2: My Movies / My TV and New Releases. Never: Rate, What to watch / Tonight's pick.**

## Where a list helps

| Page | List? | Why |
|---|---|---|
| Search results ("love"), genre, country browse | **Yes (phase 1)** | The job is scanning: full titles (today's grid cuts "Dr. Strangelove or: How I Learned…" to one line), year, film/TV, genres, a blurb. |
| Person page | **Yes (phase 1)** | A filmography is read by year and title. Same component, so free. |
| My Movies / My TV (Watchlist, long lists) | **Yes (phase 2)** | Long lists are searched by name, not by picture. The strip already shows your rating and watchlist state. |
| New Releases | Maybe (phase 2) | Release dates matter there, but lists are short. Do it only if the shared component makes it nearly free. |
| Rate | **No** | Rating is fast and visual; a row would halve the titles per screen and slow it down. |
| What to watch, Tonight's pick, Watch Together | **No** | A few curated picks, each with its own "why" line. Not a scanning job. |

## The row (`TitleRow`, or `PosterCard layout="row"`)

Phone (390): poster 80×120 (`rounded-card shadow-card`, same `aria-label="{title}: details"` link and sheet behaviour), then a text column:

1. Title, `text-title` (15/20, bold), **two lines then ellipsis** (grid cuts at one line).
2. Meta, `text-meta text-muted`, one line: `2003 · Movie · Comedy, Romance`. TV keeps today's season line (`seasonMeta`): `S3 · Mar 2025 – now · TV · Drama, Crime`. First two genres from `genre_ids` (already in the search results; names via the genre map the page already loads).
3. The strip, 44px, **pinned to the bottom of the poster** so every row is 120px and the strips line up down the page.

Rows are separated by a 1px `border-border` hairline (decorative, so the faint token is right; rule 33a doesn't apply). No card background: like the grid, the art is the card. About **6 titles on screen vs 3** in the grid.

Strip, `variant="row"` (added to `VARIANTS` in `PosterActions.tsx`): `grid-cols-[3fr_1fr_1fr]` in `rounded-card bg-surface-2`: `[ 👎 👍 ♥ │ + │ ▶ ]`. Same order as everywhere (rule 17: rating, Watchlist, Trailer). The divider (17a) is drawn by the existing `STRIP_GROUP_DIVIDER` on both the Watchlist and Trailer cells, so ratings stay grouped. Cell widths: 3 ratings share 60%, so about 53px each at 390 and 47px at 360. **All ≥ 44px wide and 44px tall.**

Trailer in a row is a **cell**, not a band: an 80px poster is too small for a 36px band (it would cover 30% of the art). Rule 19 is about grid posters and heroes; this is the exception, listed below. Icon-only on phone (`aria-label="Watch the trailer for {title}"`, `title="Trailer"`).

≥ `sm` (640px): the overview appears, `text-[14px] leading-5 text-muted`, 2 lines (3 at `lg`). Hidden on phone to keep rows tight; tap the row for the full text on the title sheet.

Desktop (1280, `lg`): **two columns of rows** (`grid-cols-2 gap-x-8`), poster 96×144, overview 3 lines, strip `max-w-[400px]` with the Trailer cell labelled `▶ Trailer` (`grid-cols-[3fr_1fr_1.5fr]`, 16px icon, 14px bold). One column of 1230px-wide rows would leave the eye travelling too far from poster to strip. 640–1023px: one column.

### Where to watch (optional, desktop only, phase 3)

A quiet line under the overview: up to three 24px provider logos (`rounded-chip`) and "Streaming" (`text-meta text-muted`; logos are the only other colour, rule 8). **It needs one TMDB call per row** (no provider data in search results), so: only at `lg`, only for rows scrolled into view, only your own services if set, cached. It's a nice answer to "can I watch it tonight?" (rule 26), but it is the only part with a cost, so it ships last and separately. Shown in `21-list-search-1280*.jpg` for six rows.

## Switching

- A two-button segmented control, **icon-only** (`LayoutGrid`, `List`, Lucide 20px/2px), 44px wide each, `role="group" aria-label="View"`, `aria-pressed` on each, `aria-label="Grid view"` / `"List view"`. Look matches the Movies/TV Shows control next to it (`mediaToggle`).
- Placement: in `ResultFilters`' `leading` slot right after the Movies/TV toggle (so `[Movies|TV] [▦|☰] ········ [Filter]`); on browse pages with no filter bar, in the header row beside the same toggle. See `22-` and `23-toolbar-*-390.jpg`. It fits on one line at 390 (verified) and wraps the Filter button below at ≤ 360, which is acceptable.
- Remembered: one key, `localStorage["view"] = "grid" | "list"`, read after mount (wrapped in try/catch; grid if missing or blocked). Show the grid skeleton until it is read so there's no flash of the wrong layout. Not in the URL (a shared link shouldn't force a layout).
- Loading: three skeleton rows (`32-loading-390.jpg`), reusing `Skeleton`'s tokens. Empty/error states are the existing `EmptyState`/`ErrorState`, unchanged (`33-empty-390.jpg`).
- Infinite scroll, "Load more" and sort/filter work unchanged; they act on the data, not the layout. `trimToFullRows` only applies to the grid (it counts columns); skip it in list view.

## Contact sheet (rule 35)

`30-contact-sheet-390*.jpg`, dark and light, all real titles from the live search: loved + on watchlist (Love Actually), watchlist only (Thor: Love and Thunder), liked (Crazy, Stupid, Love.), didn't like (Love & Other Drugs), longest title and a 1964 film (Dr. Strangelove…), animated film (Kung Fu Panda 4), **no poster** (Death Love, real), **no overview** (Žně 1950, real), TV with season line (Boundless Love), animated TV (Love, Death & Robots). Person page: `31-list-person-390.jpg`. TV at 1280: `34-list-tv-1280.jpg`. Light theme: the `-light` images.

## Accessibility and guidelines check

- Tap targets ≥ 44px in both directions on the strip, toggle and Filter. Exception: below 360px viewport width the rating cells are under 44px wide (47px at 360 is fine; ~39px at 320), the same exception the grid strip already has.
- Every icon-only control has an `aria-label`; icons `aria-hidden`; toggles use `aria-pressed` (rule 31). The row is a list (`<ul>/<li>`), each `<li>` an `<article>`-like group with one `<h3>`.
- Focus: `focus-visible` outlines in `--color-focus`, inset on the strip cells, same as today's strip (rule 32). The row has two links to the same place (poster, title); keep the title out of the tab order like the grid does.
- Colour is never the only signal (selected icons are also filled). No new colours or tokens. Selected toggle state reuses the accent fill of the existing Movies/TV control.
- **Knowing deviations:** (1) Trailer is a strip cell on phone, not a band (rule 19, reason above). (2) The selected toggle is purple, which rule 6 reserves for "on your watchlist"; it matches the neighbouring Movies/TV control for now. A follow-up could make both neutral.
- No motion added.

## Build plan (suggested, for the PR body)

1. `PosterStrip` `variant="row"` + `TitleRow` + `useViewMode()` + `ViewToggle` + tests (pure meta/genre helper, view-mode storage fallbacks). Done when: Discover/search/person/genre can switch grid ↔ list, the choice survives reload, and tap targets are ≥ 44px at 390.
2. My Movies / My TV (and New Releases) use the same toggle.
3. (Optional) Streaming line at `lg`, with a lazy, cached provider lookup.
