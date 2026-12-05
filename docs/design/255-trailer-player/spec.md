# #255: The trailer player (size, layout, controls, where it opens)

Issue #255. Builds on the Trailer band (#237, style guide rules 19–20) and the title page (#245). House rules: `docs/design/style-guide.md`.

**Status: options for the owner to pick from. Nothing is built until the owner chooses.**

All images are real screenshots of the local app (main at #258, dev login, Playwright, dark theme unless marked `-light`). The trailers are the real TMDB → YouTube trailers, playing. The option mockups are drawn into the real pages in the browser with the app's tokens, the real wide strip copied from each title page, and Lucide icons. YouTube's own controls show only while you hover or tap (`18-A-controls-1280`), so most shots show the bare picture.

| | Images |
|---|---|
| **Options side by side** | **`40-options-390`**, **`41-options-1280`**, **`42-options-landscape`** |
| **Contact sheets (option A)** | **`65-contact-sheet-A-390`** (8 titles, three entry points), **`66-contact-sheet-A-1280`** (4 titles); each one is `60-NN-…` / `61-NN-…` |
| Today | `01-before-grid-*`, `02-before-player-grid-*`, `03-before-player-landscape-844`, `04-before-player-sheet-*`, `05-before-player-page-*` (and `-390-light`) |
| A. Theatre | `10-A-grid-*`, `11-A-sheet-1280`, `12-A-page-390`, `13-A-landscape-844`, `14-A-page-390-light`, `18-A-controls-1280` |
| A states | loading `15-A-loading-390`, no trailer `16-A-no-trailer-390`, failed `17-A-error-1280`, autoplay blocked `60-07` / `61-03` (Grey's Anatomy: YouTube's play button) |
| B. Tidy today's box | `20-B-grid-*`, `21-B-landscape-844` |
| C. In the hero | `30-C-page-*`, `31-C-sheet-from-grid-*` |

## 1. What today's player does

One component, `components/movies/TrailerModal.tsx`, opened from the grid's Trailer band on 7 pages, from the title page/sheet (`TitleTrailer`) and from Decide (`TrailerButton`). It's a centred box, `max-w-4xl` (896px), with a header bar (title + ✕) above a 16:9 YouTube frame, over the page dimmed to 80% black.

What's wrong with it, worst first:

1. **Phone turned sideways: you can't close it** (`03-before-player-landscape-844`). The box is 812px wide, so the video is 457px tall on a 390px-tall screen; the header and ✕ are off the top. There's no Esc on a phone, and the only "outside" to tap is a 16px strip at each side.
2. **Phone upright: the video is small** (`02-before-player-grid-390`): 358 × 201, about a quarter of the screen, and the rest is the dimmed grid, which still reads as busy.
3. **The ✕ is a bare 20px icon** with no padding: a ~20px tap target (rule 30 wants 44).
4. **Over the title sheet there are two ✕s** (`04-before-player-sheet-1280`): the sheet's own ✕ still shows at the top-right, next to the player's.
5. **Light theme puts a white bar on top of the video** (`05-before-player-page-390-light`): a trailer is a cinema moment; a white header fights it.
6. **Keyboard:** focus doesn't move into the player, isn't kept there (Tab walks into the page behind), and doesn't go back to the Trailer band on close. Once you click the video, Esc stops working (the YouTube frame keeps the keys; that's a browser limit, not a bug we can fix), so the ✕ has to be easy to reach.
7. **Copy and states:** "Loading trailer..." (three dots, not "…"); a failed request shows "No trailer available", the same as a title with no trailer, with no way to retry.
8. Nothing on the player helps you act on what you just watched: to add it to your watchlist you close it and find the poster again.

## 2. The options

### A. Theatre: as big as the screen allows, on black (recommended)

`40-options-390` (2nd), `41-options-1280` (2nd), `13-A-landscape-844`, contact sheets `65`, `66`.

- **Where:** one player for every entry point, over everything (grid, title sheet or title page), so it looks and works the same wherever you tap ▷ Trailer (principle 2).
- **Size:** the video is as large as fits **both** ways: full width on an upright phone (390 × 219); filling the screen height on a phone turned sideways (693 × 390); up to 1280px wide on desktop, never taller than the screen leaves room for (1123 × 632 at 1280 × 800).
- **Around it:** black (solid on phones; 94% on desktop so you still sense the page behind). A slim bar above: the title, "Trailer" under it, and a 44px round ✕. Below: **the title's strip** (`[ 👎 👍 ♥ │ + Watchlist ]`, the title page's wide one), because "do I want to watch this?" is answered right after a trailer. On desktop a quiet "Esc to close" sits at the right of the strip.
- **Phone upright:** a quiet line under the strip, "Turn your phone sideways for a bigger picture".
- **Phone sideways:** only the video and the ✕ (in the corner, clear of the notch). No title, no strip: turning the phone means "I'm watching".
- **Controls:** YouTube's own (play/pause, sound, captions, full screen, seek). We add only close.

Why: a trailer is the one moment the app is a cinema, so it gets the whole screen and the rest goes quiet (principles 1 and 3). It fixes every problem in §1 and needs no change to the grid, the sheet or the page.

Costs: a slightly bigger build than B (the strip inside the player needs the title's entry state; §3.6).

### B. Tidy today's box

`20-B-grid-*`, `21-B-landscape-844`.

Same centred box (896px max), restyled black with a white title and a 44px ✕, sized to fit the screen's height so it works sideways. Focus and copy fixes as in A. No strip, no hint.

Why you might pick it: smallest change. Why not: the phone picture stays 358 × 201 and the grid still shows around it; it fixes the bugs but not the "how big" question.

### C. In the title's hero

`30-C-page-*`, `31-C-sheet-from-grid-*`.

The trailer plays **in place of the backdrop** at the top of the title page. From a grid poster's band, the title sheet opens with the trailer already playing in its hero. A "✕ Close" pill on the video puts the backdrop back.

Why you might pick it: one place for the trailer, with Where to watch and the strip right under it. Why not: the phone picture is still only 390 × 219 and scrolls away with the page; tapping a band on the grid becomes a heavier hop (a whole sheet opens); and on the sheet the pill collides with the sheet's ✕ (`31-C-sheet-from-grid-390`), so the sheet's ✕ would have to move. Turning the phone sideways shows the page sideways, not a big video.

## 3. Build spec for A

### 3.1 One component
- Replace `TrailerModal` with **`components/ui/TrailerPlayer.tsx`**, same props (`movieId`, `movieTitle`, `mediaType`, `onClose`), so the 7 pages, `TitleTrailer` and `TrailerButton` switch by changing the import. Rendered **through a portal into `document.body`** everywhere (today only `TitleTrailer` portals), so it always sits above the sheet.
- `role="dialog" aria-modal="true" aria-labelledby="trailer-title"`. The Sheet's Esc handler already steps aside when a second modal dialog is open, so Esc closes the player first, then the sheet.

### 3.2 Frame and size (all fixed black/white: it sits on video in either theme, rule 28)
- Root: `fixed inset-0 z-[60] force-dark flex flex-col items-center justify-center bg-black sm:bg-black/94 overscroll-contain pt-[max(8px,env(safe-area-inset-top))] pb-4`. `force-dark` keeps the strip's tokens dark in light theme (`14-A-page-390-light`). Body scroll locked as today.
- Column: `flex flex-col gap-3 sm:gap-4` and width
  - phone: `w-[min(1280px,100vw,calc((100dvh-152px)*16/9))]`
  - ≥640: `sm:w-[min(1280px,calc(100vw-96px),calc((100dvh-168px)*16/9))]`
  The 152/168px is the bar, the strip, the gaps and the padding, so the video is never taller than the screen leaves room for. Use `dvh`, not `vh`, so mobile browser bars don't push the strip off.
- **Sideways phone** (`@media (max-height: 500px) and (orientation: landscape)`; a custom variant in `globals.css`, or `max-h-[500px]:landscape:`): no padding, column `w-[min(100vw,calc(100dvh*16/9))]`, the title and the strip hidden, the ✕ `fixed top-[max(8px,env(safe-area-inset-top))] right-[max(8px,env(safe-area-inset-right))]`.

### 3.3 Pieces
- **Bar:** `flex min-h-11 items-center justify-between gap-3 pl-4 pr-2 sm:px-0`.
  - Title: `<h2 id="trailer-title" class="min-w-0 truncate text-title text-white">`, then `<span class="block text-meta font-normal text-white/70">Trailer</span>`. Long titles truncate on one line (`60-01`).
  - ✕: `<button aria-label="Close trailer" class="grid size-11 shrink-0 place-items-center rounded-full bg-white/12 text-white hover:bg-white/20 transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">`, Lucide `X` 22px, `aria-hidden`.
- **Video:** `relative aspect-video w-full overflow-hidden bg-black sm:rounded-card`; iframe `absolute inset-0 size-full`, `title="{title} trailer"`, `allow="autoplay; encrypted-media; picture-in-picture; fullscreen"`, `allowFullScreen`.
  - `src`: `https://www.youtube-nocookie.com/embed/{key}?autoplay=1&rel=0&playsinline=1`. `nocookie` is already allowed by the CSP (`lib/securityHeaders.ts`) and sets no tracking cookies until play. `playsinline=1` stops iPhones jumping straight to their own full-screen player, so the ✕ and strip stay reachable.
  - **Start with sound.** The tap on ▷ Trailer counts as permission in most browsers. Where a browser blocks it (some phones), YouTube shows its red play button and one tap starts it (`60-07`). Don't start muted: a trailer with no sound isn't a trailer, and people then hunt for the sound control.
- **Below:** `flex items-center justify-between gap-4 px-4 sm:px-0`.
  - Left: the title's strip, `max-w-[480px] flex-1` (§3.6).
  - Right, ≥1024 only: `<p class="hidden lg:block text-meta text-white/60"><kbd class="rounded border border-white/30 px-1">Esc</kbd> to close</p>`.
- **Turn hint** (phone upright only): `<p class="flex sm:hidden landscape:hidden items-center justify-center gap-1.5 text-meta text-white/60">` with Lucide `Smartphone` 16px and "Turn your phone sideways for a bigger picture". Optional `pointer-coarse:` so it never shows on a narrow desktop window.

### 3.4 Close, keyboard and focus
- **Close by:** ✕; Esc; a tap/click on the black around the video (not on the bar, video or strip).
- **On open:** focus moves to the dialog's title bar (`tabIndex={-1}` on the column), not the ✕, so a stray Space or Enter doesn't close it, and Esc works straight away.
- **Tab stays inside:** ✕ → video → strip buttons → ✕. Copy the trap in `components/title/Sheet.tsx`.
- **On close:** focus goes back to the Trailer band (or button) that opened it, and the page underneath keeps its scroll position.
- Inside the YouTube frame its own keys work (k play/pause, m mute, f full screen, c captions). Esc there doesn't reach us, so the ✕ stays visible and is one Shift+Tab away.

### 3.5 States
| State | What shows | Image |
|---|---|---|
| Loading | The title's backdrop at 35% opacity in the video box, a 28px white spinner, "Loading trailer…" (`role="status"`) | `15-A-loading-390` |
| No trailer | The backdrop at 35%, "There's no trailer for {title} yet." The strip still works. | `16-A-no-trailer-390` |
| Request failed | The backdrop at 35%, "Couldn't load the trailer." and a **Try again** button (`h-11 rounded-control border border-white/30 px-4 text-[15px] font-bold text-white`, Lucide `RotateCw` 16px) | `17-A-error-1280` |
| Autoplay blocked | YouTube's play button in the frame; nothing to build | `60-07`, `61-03` |
| No backdrop | Plain black box behind the message | (not mocked) |
| Signed out | No strip; the rest the same | (not mocked) |

The trailer API returns only `{ key }` today. "Failed" vs "none" needs the client to tell a failed `fetch` (or non-200) from `{ key: null }`, and the backdrop needs passing in as a prop (`backdropUrl`, optional). Both are small.

### 3.6 The strip inside the player
- Reuse the title page's: `<TitleEntryProvider kind titleId isLoggedIn><TitleStrip … /></TitleEntryProvider>` (`components/title/TitleEntry.tsx`). Same look (`PosterStrip variant="wide"`), same saving, same toasts.
- After a change in the player, the poster's strip on the grid and the title page's own strip must show it when the player closes. `announceTitleSaved` already refreshes the grid; check the title page's provider listens too, and add that if not.
- Hidden when signed out, and in the sideways layout.

### 3.7 Motion
- Fade the black in and out at 200ms `ease-overlay` (opacity only), off under `prefers-reduced-motion`. No zoom or slide: the video appearing is the event.

## 4. Web Interface Guidelines check

Passes: icon button labels, `aria-hidden` icons, focus visible (white on black), focus trap and return, 44px targets, `overscroll-behavior: contain`, safe-area insets, `…` in loading copy, `aria-live` via `role="status"` / `role="alert"`, reduced motion, no zoom-blocking.

Rules knowingly not followed:
- **"Media controls need keyboard support" / "captions":** we rely on YouTube's player for both. It has keyboard shortcuts and captions (`c`); building our own controls would need the YouTube IFrame API script, a CSP change and much more code, for no gain to the user.
- **"Title Case for headings/buttons":** the app uses sentence case (style guide rule 14), so "Close trailer", "Try again".
- **"URL reflects state":** the open trailer isn't in the URL (it's a momentary overlay, and the title's URL already is). The phone **Back** gesture closing the trailer is a suggested follow-up, not part of this build.
