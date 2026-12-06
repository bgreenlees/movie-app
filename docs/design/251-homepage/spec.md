# #251 build spec: signed-out homepage + Tonight's pick + home shelves

This follows `docs/design/style-guide.md` (numbers in brackets are its rules) and reuses the #245 title page pieces (`docs/design/245-card-refine/spec.md`) that PR #249 builds. Use token names only; there are no new tokens.

## 1. Signed-out homepage (`app/page.tsx`)

Images: `10-signed-out-390/1280`, `11-signed-out-full-390/1280`. The page stays `force-dark`. The colour orbs go, on both `/` and `/login`.

| Part | Phone (<640) | Desktop |
|---|---|---|
| Header | Logo + "What's Up Next" (`font-extrabold`), "Sign in" quiet button (44px, `border-white/20`) → `/login` | Same, `max-w-7xl px-6` |
| Poster wall | 16 posters, 4 columns, `gap-2`, rotated −4°, 55% opacity, `aria-hidden`, under a top-to-bottom scrim (`bg/70% → bg/88% 40% → bg 92%`) | 24 posters, 8 columns, `gap-3`; scrim left to right `bg 8% → bg/90% 42% → bg/55% 70% → bg/40%`, plus `bg` fading up from the bottom 30% |
| Promise | `font-display` 40/46 "Know what to watch tonight." | 60/66 |
| Lede | 17px `text-text/88`: "Rate what you've seen and get picks for your taste. Keep one Watchlist for films and TV, and see which of your services has each one." | 19px, `max-w-[560px]` |
| Main button | **Full-width white button** (`bg-white text-[#111]`, 48px, `rounded-control`), Google "G" + "Continue with Google", calls `signIn("google")`. Under it, `text-meta text-muted`: "New here? The same button makes your account." | Auto width |
| Sample card | Full width under the button | 360px on the right, vertically centred |
| How it works | Stacked | Three columns, `gap-10` |
| Trending this week | `w-[120px]` posters, horizontal scroll | `w-[132px]` |
| Footer | "Ready for tonight?" + the button again; TMDB attribution in `text-meta text-muted` | Row |

- **The white button is deliberate:** purple means "on your watchlist" only [6]. White on the dark page is the boldest thing, and it's the only thing we want pressed.
- **Sample card:** a static, non-interactive render (`aria-hidden="true"`, `inert`) of the #245 phone title page top: 16:9 backdrop with the 40px Trailer band, eyebrow "Tonight's pick", title, meta, the wide strip shown **loved + on watchlist**, and "Watch on Netflix". Use a fixed title (a TMDB id in a constant, e.g. *Steps*, 1595124, on Netflix US) so it never shows a title with no services. Server-render it; no client fetch.
- **How it works:** the three pictures are static renders of real components: three posters with a 36px grid strip (love filled `--color-love`, like filled `--color-like`) [5]; two "Watch on" rows; a "Tonight for you both" mini card (reuse `TonightForYouBoth`'s look with two initials). Headings 18px bold; body `text-body text-muted`, at most two lines each. Copy:
  - **Rate in one tap.** "Thumbs down, thumbs up or love, right under every poster. Your ratings shape your picks."
  - **See where it's streaming.** "Tell us your services once. Every title shows where you can watch it tonight."
  - **Pick together.** "Link up with a friend or partner and get picks you'll both enjoy."
- **Trending this week:** `tmdb.getTrending()` (movies, week), server-side with `revalidate: 3600`. Plain poster links to `/movie/{id}` (public). No strip here, because signed-out users can't rate. Under it, `text-meta text-muted`: "Tap any title to see where to watch it, no account needed."
- **Poster wall data:** `getTrending()` + `getTrendingTV()`, first 16/24 with posters. Use `next/image` with `sizes="120px"` and `priority` on the first row only.
- **Signed in:** `/` still redirects to Discover, as now.
- **Error/empty:** if TMDB fails, the wall and trending row are left out and the page still works (promise, button, How it works). There's no spinner: it's server-rendered.

## 2. Tonight's pick hero (Discover, all signed-in options)

Images: `20-A-*` (new and active, 390 and 1280).

**Data: `GET /api/home/pick?skip=<ids>`** returns `{ id, mediaType, title, year, runtime, genres, vote, backdropPath, posterPath, provider: {id, name, logoPath} | null, because: string[] , kind: "pick" | "popular" }`.
- **Active user** (≥3 positive ratings): take the top of today's recommendations (`app/api/movies/recommended` logic; reuse it, don't fork it) **filtered to titles streaming (flatrate) on the user's services** in their region. `because` = the 1–2 seed titles that produced it (the recommender already walks seeds; return the seed with the result).
- **No services saved:** the top recommendation, `provider: null`.
- **New user** (<3 ratings): `kind: "popular"`, this week's trending title that has a backdrop.
- Never a title the user has rated, marked not for me, or already put on the Watchlist. `skip` lets "Another pick" ask for the next one; cache the top 5 per user for the day so the pick doesn't change on every visit.
- The grid below must **not** repeat the hero's title.

**Layout**
- **Phone:** the #245 phone hero: full-bleed `aspect-[4/3]` backdrop with the 44px Trailer band [19, 22]. Then, `px-4 pt-4`: eyebrow (`text-label uppercase text-accent-text`, the existing eyebrow), title `font-display` 32/38, meta `text-meta text-text/85`, the "why" line `text-meta text-muted` with the seed titles in `text-text font-bold`, the **wide strip** [18], the "Watch on {service}" button (#245 §3 style, full width), then **Another pick** right-aligned (16px `RefreshCw` icon + label, `text-muted`, 44px tall).
- **Desktop:** a 400px band, full-bleed backdrop from 22% to the right (`object-position: center 25%`), with a scrim that fades into the page using `--color-bg` via `color-mix` [28] (`bg 22% → bg/92% 34% → bg/70% 50% → transparent 75%`, plus a 120px `bg` fade at the bottom). Text in `max-w-7xl px-6 pt-11`: title 48/54, the strip `w-[420px]`, then "Watch on" (300px) and Another pick in one row. No poster here: this isn't the title page, and the backdrop is the one picture [3].
- The title and backdrop link to the title page (the sheet, once #249 lands). The strip works exactly as on the title page.
- **New user:** eyebrow "Popular this week"; why line "Rate a few films you've seen and this becomes a pick just for you."; in place of "Watch on", a quiet 48px row with a `SlidersHorizontal` icon: "Add your services to see where it's streaming" → services settings.
- **Loading:** a `bg-surface-2` block of the same size (4:3 on phones, 400px on desktop) plus two text skeleton lines. Never a layout jump.
- **Error, or no pick:** the hero is left out and Discover looks as it does today.
- **No backdrop:** skip that title (the picker only returns titles with a backdrop).

## 3. Home shelves (option C; option B uses the same shelves)

Images: `40-C-*`, `41-C-*` (B: `30/31-B-*`).

- **Shelf** = an `h2` (`text-h2`), an optional `text-meta text-muted` note, a "See all" link on the right (`text-meta font-bold text-muted` + 16px chevron; never purple [6]), and a horizontal row of **`PosterCard`** at `w-[150px]` (phone) / `w-[160px]` (desktop), `gap-4`, `overflow-x-auto snap-x`, with `scroll-padding` matching the page gutter. Keyboard: the row is a list; cards stay in tab order.
- **At most two shelves**, in this order, each only if it has items:
  1. **Continue watching** (shows with `watching` and a next episode): a 300/340px card, `bg-surface rounded-card border-border`, the 16:9 episode still (TMDB `still_path`, falling back to the show backdrop) with the existing 3px progress bar, show name (bold 15px), "S2 · E5 · {episode name}" (`text-meta text-muted`), then two 44px buttons: **"Watch on {service}"** (logo + name) and **"Watched"** (check icon, `text-muted`), which marks that episode and advances the card in place. "See all" → My TV.
  2. **New on your services** (active): movies and TV released in the last 75 days, streaming on the user's services, by popularity. The caption meta line is the service name. "See all" → New Releases.
  - **New user, instead:** **Rate a few you've seen**, note "Each one makes your picks better.", well-known titles from the existing rate queue (`/api/rate/queue`). Rating one removes it from the shelf. "See all" → Rate.
- Then today's Discover controls and grid, with the heading **"More for you"** (new users: "Discover"), at `text-h2` size so it reads as a section, not a second page title.
- **Data:** Continue watching needs the next episode per show (TMDB `tv/{id}/season/{n}/episode/{m}`), fetched server-side for at most 6 shows. New on your services reuses TMDB discover with `with_watch_providers` + `watch_region` (as New Releases does). There's no new database field.

## Accessibility and guidelines

- Every tap target ≥ 44px [30]; the grid strip at 360px keeps its listed exception.
- The hero is a `<section aria-labelledby>` pointing at its title; "Another pick" is a button with a live region (`aria-live="polite"`) announcing the new title.
- The poster wall and sample card are `aria-hidden`; real content never hides inside them.
- Text on art: the signed-out promise sits on a ≥ 88% `bg` scrim, so it's ≥ 7:1 even on white posters; the desktop hero scrim is the rule-29 curve, extended.
- Motion: none on load. "Another pick" crossfades in 200ms, off under `prefers-reduced-motion` [33].
- Web Interface Guidelines: no rule knowingly broken. The shelves scroll horizontally, so each row keeps visible "See all" links as the non-scroll path to everything in it.
