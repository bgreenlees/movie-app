# #247: Show the three ratings as one group on the poster strip

Mocked on the real Discover grid (dev login, real posters), injected into the real `PosterStrip` markup. Dark at 390 and 1280, light at 390 for the favourite. Each column shows one poster resting, one loved, one on the watchlist.

- `strip-variants-390-dark.jpg`, `strip-variants-1280-dark.jpg`, `strip-variants-390-light.jpg`

## Variants
| | What | Notes |
|---|---|---|
| a | 1px inset divider between ♥ and + | Says "+ is different". Doesn't say which three are ratings. |
| b | a + 3px dots between 👎 · 👍 · ♥ | Dots are the "middle-dot join" generated tell (frontend-design skill). Adds 3 marks per card. |
| c | a + ratings pulled closer, + gets more room | **Breaks the tap-size rule.** Cells are already only 43px (390) and 40.6px (1280) wide, so there's no spare room: tightening means 36px-wide ratings cells (mocked). Without shrinking, c is identical to a. |
| d | a + faint pill behind the three ratings | Says "these three belong together" with one shape and no extra marks. Cells stay full size (the pill is visual only). |

## Recommendation: d
The pill is the only option that shows which buttons are the ratings (the user's actual confusion), and it does so with no extra marks and no smaller tap targets.

## Build spec for d (worker-245)
In `components/ui/PosterActions.tsx` `PosterStrip`:
- Rating group (`role="group"`): add `relative`; add a decorative pill behind the buttons: `absolute inset-x-1 inset-y-1.5 rounded-full bg-text/8` (mocked as `color-mix(in srgb, var(--color-text) 8%, transparent)`), `aria-hidden`, `pointer-events-none`. Rating buttons get `relative z-10`. Button sizes, order, `aria-*` and focus outlines are unchanged.
- Divider: on the + button (`relative`), a decorative inset line only while not on the watchlist: `absolute left-0 inset-y-[11px] w-px bg-text/22`. When on the watchlist the purple block is the separator, so no line.
- Tokens only (`--color-text` at low alpha); no new colours. Works in light and dark (`strip-variants-390-light.jpg`).
- Check: a focused rating button's inset outline sits inside the pill; the loading state (`disabled`) shows the pill at the same `opacity-60`.

## Checks
- Style guide: #9 (rest = muted, selected = coloured and filled) unchanged; #11 (Lucide icons) unchanged; #16/#17 order unchanged; #30 tap targets unchanged for a, b, d (c breaks it).
- Vercel guidelines: touch targets (d keeps them), "colour is never the only signal" (the pill is a shape, and the pressed state is still filled), focus-visible unchanged.
- Known exceptions already in the style guide: grid strip cells are under 44px wide (#30).
- Mock method: CSS and pseudo-elements injected over the live strips, so spacing is real; the pill alpha (8%) and divider alpha (22%) are the values to build.
