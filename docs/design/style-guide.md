# What's Up Next: style guide (draft)

**Status: draft for the owner to approve with PR #246.** It covers rules approved so far in #218, #237 (poster strip and band) and #245 (title page). Tokens live in `app/globals.css` (Cinema dark, with light overrides). Each rule says why, and links the reference images.

Shorthand: `#237` = `docs/design/237-poster-actions/`, `#245` = `docs/design/245-card-refine/`.

## Principles

1. **The poster or backdrop is the hero; everything else is quiet.** People choose films by their pictures, so the art gets the space and controls stay out of its way. See `#245/65-contact-sheet-390.jpg`.
2. **One component per idea, used everywhere.** A copy drifts, and a shared component can't. The title page is one component, shown as a sheet or a page (`#245/70-sheet-390.jpg`, `71-sheet-1280.jpg`).
3. **Spend boldness in one place per screen.** When everything is loud, nothing is.

## Colour

4. **Colour means something, or it isn't there.** Decoration in colour teaches people to ignore colour.
5. **Red heart = loved** (`--color-love`). **Blue thumb = liked** (`--color-like`). **"Didn't like" has no hue** (`--color-text`, filled). "No" isn't an error, so it doesn't get red. See `#237/30-card-390.jpg`.
6. **Purple = on your watchlist**, and nothing else: no purple links, no purple "Add a note", no purple "press me" buttons. One colour with one meaning is learnable. See `#245/60-10-naked-gun-390.jpg`.
7. **Never reuse `--color-success`, `--color-danger` or `--color-warning` for a rating.** They already mean "it worked", "error" and "careful".
8. **Provider logos are the only other colour.** They're brand marks people recognise faster than names. See `#245/60-08-casablanca-390.jpg`.
9. **At rest, controls are `text-muted`. Selected, they're coloured and filled.** Colour is never the only signal (WCAG 1.4.1).
10. **Use token names, never new hex values.** If something truly needs a new token, propose it in the PR with a reason.

## Icons and words

11. **Lucide only, 2px stroke, round caps.** One family keeps every icon consistent. No emoji or text glyphs (✎, ⊘, ▶) as UI icons.
12. **Sizes:** 20px on the grid strip, 22px in the wide strip, 16px in quiet rows and links, 14px in the Trailer band label.
13. **Say "Watchlist", never "Queue".** That's the word people already use, and one name everywhere is easier to learn. "+ Watchlist" when off; "✓ On watchlist" when on.
14. **Sentence case and plain verbs:** "Watch on Netflix", "Add a note", "Not for me", "Rent or buy on …". No all-caps labels, apart from the existing eyebrow.
15. **Name the service, not the plan:** "Paramount+", not "Paramount Plus Premium".

## The poster strip and Trailer band

16. **Every poster carries its strip: `[ 👎 👍 ♥ + ]`, attached under it.** You can rate or add a title right where you see it. See `#237/20-trailer-1a-scrim-390.jpg`.
17. **The same order everywhere:** rating, then Watchlist, then Trailer, so you never hunt for a control.
17a. **A thin divider separates the ratings from Watchlist: `[ 👎 👍 ♥ │ + ]`.** A 1px line in `--color-divider` (#71717a: 3.4:1 on the dark strip, 4.1:1 on the light one; `--color-border` is far too faint for this), inset from the top and bottom, on the grid strip and the title page's wide strip alike, so it's clear which buttons are ratings (a user couldn't tell). It doesn't change any cell's width or tap target. The grouping lives in one constant (`STRIP_GROUP_DIVIDER` in `components/ui/PosterActions.tsx`).
18. **On the title page the strip goes full width (`variant="wide"`), and the Watchlist cell carries its word.** It's the main action there, so it's the biggest control. See `#245/60-01-barbie-390.jpg`.
19. **Trailer is a band along the bottom of the image** (a black scrim, a 1px `white/20` edge, a `white/80` label): 36px on grid posters, 44px across a hero or desktop poster. The trailer is secondary, so it's attached to the picture, never a loud button.
20. **The band is a sibling of the image link, never inside it.** A tap above the band opens the title; a tap on the band plays the trailer.

## The title page

21. **One `TitlePage`**: a sheet over the grid from a poster, a full page from a link. Only the frame, the ✕ and the nav differ. See `#245/spec.md` §1.
22. **Phone: the backdrop is the only hero image (4:3), with the band; no small poster.** Two pictures of the same film compete. See `#245/65-contact-sheet-390.jpg`.
23. **Desktop: keep the full-bleed backdrop, plus a poster about half the hero's height (`lg:w-72`) carrying the band.** Larger screens have room for both, and the poster anchors the page. See `#245/66-contact-sheet-1280.jpg`.
24. **No backdrop: the poster becomes the hero on the accent-glow fallback.** There's always one picture, never an empty box. See `#245/60-09-dirty-hands-390.jpg`.
25. **Text column order:** eyebrow, title, meta, strip, Where to watch, tagline, overview, credits, then a quiet row (Add a note · Not for me · Share). The things you act on come before the things you read.
26. **Where to watch sits directly under the strip, with your services first** as "Watch on X" buttons. Others ("Also on …") and rent/buy stay collapsed. "Can I watch it tonight?" is the next question after "do I want to?". See `#245/spec.md` §3.

## Readability over art

27. **Text on art always has a scrim.** Measure the worst single pixel behind it: at least 4.5:1 for small text, 3:1 for display titles. See `#245/spec.md` §5.
28. **Scrims on art use fixed black or white** (they sit on pictures, in either theme). **Scrims that fade into the page use `--color-bg` via `color-mix`,** so they work in light theme too.
29. **Desktop hero scrim:** `bg 0% → bg/92% 30% → bg/80% 60% → bg/50% 100%`. Today's lighter one dropped to 2.3:1 on bright art.

## Touch, focus and motion

30. **Tap targets of at least 44px.** Any exception is listed in the PR with a reason (the grid strip at 360px is one: 39.5px wide).
31. **Icon-only buttons have an `aria-label`; icons are `aria-hidden`.** Toggles use `aria-pressed`; disclosures use `aria-expanded`.
32. **Visible `:focus-visible` outlines in `--color-focus`, inset on strips and art** (where they'd otherwise be clipped). They're white on the Trailer band and the sheet's ✕.
33. **Motion only answers an action** (press, open, close), at 150–200ms, and is off under `prefers-reduced-motion`.
33a. **Dividers and other meaningful lines or icons need at least 3:1 contrast against their background; measure it.** (WCAG 1.4.11.) `--color-border` is for card edges, not for lines that carry meaning.

## Design PR practice

34. **Start from real screenshots of today's screen** (local app, dev login, Playwright, 390 and 1280). Never draw from memory, because a design must fit the real data and layout.
35. **Sample many real titles in a contact sheet,** not one hand-picked example: bright, dark, busy, faces low, long title, TV, animated, old, no art, and rated + on watchlist. One example hides the cases that break. See `#245/65-contact-sheet-390.jpg`.
36. **Show both widths, dark and light, and the loading, empty, error and long-content states.**
37. **Every PR ends with plain questions and a recommendation.** The owner decides, and the designer recommends.
