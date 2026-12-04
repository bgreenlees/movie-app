# #251: A real homepage

Issue #251, plus the owner's addition (Discover with a dynamic top as an option, and a signed-out homepage). Pictures first; the build spec is in [`spec.md`](spec.md).

All images are the **local app on real data** (dev login, dev database, TMDB, 2026-12-04), with the new parts composed into the real page in the browser using the app's tokens, real `PosterCard`s and Lucide icons. "New user" = no ratings and no services. "Active user" = 10 ratings, 5 on the Watchlist, Severance in progress (S2 E4 watched), services Netflix, HBO Max, Prime Video, Paramount+ and Apple TV. Every provider shown is TMDB's real US data for that title.

## Look here first

| | |
|---|---|
| **Signed-out homepage** | `50-sheet-signed-out.jpg` (phone + desktop) |
| **A · Discover + Tonight's pick hero** | `51-sheet-A.jpg` |
| **B · A separate Home page** | `52-sheet-B.jpg` |
| **C · Discover becomes home (recommended)** | `53-sheet-C.jpg` |
| Today | `01-before-signed-out-*`, `02-before-login-*`, `03/04-before-discover-*`, `05-before-what-to-watch-*`, `06-before-my-tv-*` |
| Whole-page scrolls | `11-signed-out-full-*`, `21-A-*-full-*`, `31-B-*-full-*`, `41-C-*-full-*` |

## 1. What comparable apps do

| App | First screen (signed out → signed in) | What it's for | What we take |
|---|---|---|---|
| **Netflix** | Signed out: headline "Unlimited movies, TV shows, and more", one email field, a **Trending Now** poster row, "More reasons to join", FAQ.¹ Signed in: one big backdrop title with Play, then rows ("Continue Watching", "Top 10", "Because you watched …"). | Convert, then get you playing in one tap. | Real posters beat illustrations for explaining the product. One hero + rows is the pattern people already know. |
| **Apple TV app** | Signed in: "Up Next" (continue watching) at the top, then a large rotating hero and shelves. | Resume first, then browse. | **Continue watching belongs near the top** for people mid-series. |
| **JustWatch** | Signed out: the guide itself: "Popular Movies and TV Shows", Top 5 movies, Top 5 TV shows, Top 5 providers; a filter for *your* services.¹ | Show the value before any sign-up. | Let visitors **see real titles and where to stream them without an account** (our title pages are already public). |
| **Letterboxd** | Signed out: one full-bleed film backdrop, a three-line promise (track films you've watched, save ones you want to see, tell friends what's good) and one "Get started" button, then popular films and reviews.² | Explain a habit in three verbs. | **Three short verbs + one button.** Our three are rate, see where it's streaming, pick together. |
| **Trakt** | Signed out: "Your next favorite is already out there." with three pillars: Discover, Track, Share.¹ | Same as Letterboxd, for TV + film. | Same three-pillar "How it works". |
| **Plex** | Signed out: "Welcome to Plex!" with free-to-watch rows and FAQ.¹ | Watch now, sign in later. | Rows of real art carry the page. Text is minimal. |

¹ Fetched 2026-12-04: netflix.com, justwatch.com/us, trakt.tv, plex.tv (headings read from the live pages). ² letterboxd.com blocks scripted fetches. This row comes from the public homepage as last seen and wasn't re-checked today. Signed-in rows describe the apps as they ship today and weren't fetched.

**The common thread:** signed out, show **real art, a one-line promise, one button**, and let people browse a little first. Signed in, **one big pick, then rows**, with **resume** near the top.

## 2. Journeys: what the first screen should do

| When I open the app… | The first screen should… | A | B | C |
|---|---|---|---|---|
| **"What do I watch tonight?"** | Give one confident pick, on a service I have, with one tap to start it ("Watch on Netflix") and one tap for another. | ✓ hero | ✓ hero | ✓ hero |
| **"Catch up on the show I'm watching"** | Show the next episode and where to play it, without opening My TV. | ✗ (My TV) | ✓ Continue watching | ✓ Continue watching |
| **"What's new on my services?"** | Show this month's new titles on *my* services. | ✗ (New Releases) | ✓ shelf | ✓ shelf |
| **"Rate a few things"** (new user) | Make rating the first thing to do, and explain why ("each one makes your picks better"). | partly (the banner) | ✓ shelf | ✓ shelf |
| **"Pick something with Laura"** | One tap into Watch Together. | ✗ | possible as a shelf | ✗ (stays its own page; see Q4) |
| **"Show a friend at a party" (signed out)** | Say what the app is in one line, show real art and a real title page, one sign-in button. | signed-out page | | |

## 3. Signed-out homepage (all options share it)

`10-signed-out-390.jpg`, `10-signed-out-1280.jpg`, whole page `11-signed-out-full-*`.

- **Hero:** a slanted wall of this week's real posters under a strong scrim, the promise **"Know what to watch tonight."** in the display face, one sentence on what the app does, and **one white "Continue with Google" button.** It's white, not purple, because purple means "on your watchlist" (style guide 6).
- **A real product sample:** a "Tonight's pick" card (Steps, on Netflix) shown loved and on the Watchlist, so a visitor sees the actual strip and the "Watch on" button before signing in.
- **How it works:** three pictures of real UI, not illustrations: **Rate in one tap** (strips with a red love and a blue like), **See where it's streaming** ("Watch on Netflix / Apple TV"), **Pick together** ("Tonight for you both").
- **Trending this week:** real posters. Each opens the public title page (`/movie/{id}` already works signed out), so people can explore before committing.
- **Footer:** the button again, and TMDB's required attribution.
- `/login` stays as is (it's where "Sign in" and deep links go), but it gets the same poster-wall background instead of the colour orbs, so the two pages feel like one.

## 4. Signed-in options

**A · Discover with a dynamic top** (`51-sheet-A.jpg`). A backdrop hero, **Tonight's pick for you**, above today's grid. It carries the wide strip, "Watch on {your service}", "Because you loved …" and **Another pick**. New users see **Popular this week** with "Add your services to see where it's streaming". *Smallest build; nav unchanged; answers only journey 1.*

**B · A separate Home page** (`52-sheet-B.jpg`). The same hero, then shelves: **Continue watching** (episode still, progress, "Watch on Apple TV", "Watched"), **New on your services**, **From your Watchlist**. New users: **Rate a few you've seen** and **Trending this week**. Home becomes the first tab, **replacing What to Watch** (the hero does that job), and Discover stays the full grid. *Most complete, but one more page that overlaps Discover, What to Watch and New Releases.*

**C · Discover becomes home (recommended)** (`53-sheet-C.jpg`). The hero, **two shelves at most**, then today's Discover grid retitled **More for you**. Active: Continue watching + New on your services. New: Rate a few you've seen. A shelf with nothing in it isn't shown. *Gets B's best parts with no new tab, and it can ship in two steps: the hero first (that's A), then the shelves.*

**Why C over B:** the nav already has seven items, and Discover is already where sign-in lands. Making Discover itself better avoids a second "start here" page that competes with it. **Why C over A:** A only helps "what tonight?". The two shelves cover resuming a show and what's new for you, which are the next most common reasons to open the app.

## 5. Questions for the owner (my recommendation first)

1. **Signed-out page: ship it before the party?** *Recommend yes.* It's one page with no new data except a trending call, and it's what people see when you hand them your phone. (Example: someone types whatsupnext.site and sees the poster wall and "Know what to watch tonight.")
2. **Which signed-in option?** *Recommend C, built as A first.* Example: tomorrow Discover opens on "Tonight's pick: The Electric State, Watch on Netflix"; next week, "Continue watching Severance" and "New on your services" appear under it.
3. **Hero headline on the signed-out page:** "Know what to watch tonight." *(recommended)* or keep today's "Never wonder what to watch."?
4. **Watch Together on the homepage?** *Recommend not yet.* It needs a linked partner, so most people would see an empty shelf. Revisit once the pair engine (#202) lands.
5. **"Another pick":** cycle through the next three picks in place *(recommended)*, or open What to Watch?

## 6. Suggested build tasks (not created)

1. **Signed-out homepage.** Rebuild `app/page.tsx` per `spec.md` §1 (poster wall, promise, Google button, sample, How it works, Trending, footer); `/login` gets the same background. *Done when:* `/` at 390 and 1280 matches `10-signed-out-*` and `11-signed-out-full-*`, "Continue with Google" starts Google sign-in, trending posters open `/movie/{id}` signed out, the signed-in redirect still goes to Discover, and lint, test and e2e are green.
2. **Tonight's pick hero on Discover (option A / step 1 of C).** A `TonightsPick` component and a `GET /api/home/pick` route (§2). *Done when:* Discover shows the hero for new and active users as in `20-A-*`, the pick is on one of the user's services when they have any, "Another pick" cycles in place, the pick isn't repeated in the grid below, and there are unit tests for the picker (services filter, fallback, exclusion).
3. **Home shelves on Discover (step 2 of C).** Continue watching + New on your services (active), Rate a few (new), with at most two shelves and none when empty (§3). *Done when:* it matches `40/41-C-*`, the shelves reuse `PosterCard`, Continue watching marks an episode watched in place, and the grid title reads "More for you".
4. *(Only if the owner picks B)* A Home tab replacing What to Watch in `lib/navLinks.ts`.
