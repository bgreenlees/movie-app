# Spec: Rate it or queue it

Issue #213. One model for ratings and the watch queue, plus a Rate page.

## 1. Problem and goal

Today every list row has one `status`: Want to watch, Watched (movies) or Finished (TV), Watching (TV), or Not interested. Rating sits on top of that. This forces a choice that doesn't match how people think:

- "I've seen it and I'm rating it" and "I watched it" are two separate steps, so many titles end up **Watched with no rating**, which tells the recommender little.
- You can't say "I've seen it, loved it, **and** I want to watch it again with Laura". It's either on the want list or watched.

**Goal (owner, 2026-12-02):**
1. **Rating something means you've seen it.** Keep the 3-level scale 👎 / 👍 / ♥.
2. **Queue is separate from rating.** A title can be rated *and* in your queue (a rewatch).
3. A **Rate page** whose only job is rating titles quickly, so recommendations improve.
4. **Not a recommendation change.** Every pick (solo, mood, Watch together, Decide) must come out exactly as today for the same data.

Who it's for: everyone with a list (the owner and Laura first). What changes for them: lists read **Queue** and **Rated** instead of Want and Watched, a rating never moves a title off the queue, and there's a fast way to rate many titles at once.

## 2. Scope and non-goals

**In scope**
- New columns for queue / seen / not-for-me, filled from today's `status`, with `status` kept in sync so nothing that reads it changes.
- Golden tests that pin today's picks before any change.
- API: the list routes take and return the new fields.
- UI: lists pages (Queue / Rated), poster card and its quick actions, detail page, onboarding wording, and the new **Rate page**. Screens are designed by the designer (with #184 / PR #190).

**Non-goals (later)**
- Any change to how picks are scored, seeded or filtered. That is the Recommendation Lead's area (`docs/leads/recommendation/`).
- One combined movies + TV list page. Movies and TV keep separate pages for now.
- Dropping the old `status` column. Planned as an optional last step (task 9) after a soak period, not needed for the feature.
- Finer rating scales. The owner: "the precision is false, directional is sufficient".
- Rate page sources beyond "popular" and "similar to what you've rated" (e.g. taste questions, friends' ratings).

## 3. The model

Each list row (movie or TV) gets independent facts:

| Field | Meaning | Who sets it |
|---|---|---|
| `rating` (existing) | 1 👎, 2 👍, 3 ♥; null = not rated | Thumbs on any card, detail page, Rate page, onboarding |
| `seen` (new) | You've seen it. Always true when `rating` is set | Rating sets it; "Seen it" without a rating (TV Finished, old Watched rows) |
| `inQueue` (new) | You want to watch it (again) | "+ Queue" toggle |
| `notForMe` (new) | Not interested; hide it from picks | "Not for me" |
| `watching` (new, TV only) | Partway through, with season/episode progress | TV "Watching" |

Rules, enforced in one place on every write (`lib/entryState.ts`, see §5):
- Setting a rating sets `seen = true` and clears `notForMe`.
- Turning `inQueue` on clears `notForMe`. Turning `notForMe` on clears `inQueue` and `watching`.
- `watching = true` implies `inQueue = true` (a show you're partway through is still to watch).
- Clearing a rating keeps `seen = true` (as today: clearing a rating leaves the title Watched).
- A row with none of `inQueue`, `seen`, `notForMe` left is **deleted** (e.g. "remove from queue" on a title you haven't seen). That removes its note too; the UI says so.

### What happens to today's rows

| Today's `status` | `inQueue` | `seen` | `notForMe` | `watching` | Shows up in |
|---|---|---|---|---|---|
| WANT_TO_WATCH | true | rating ≠ null | false | false | Queue (and Rated if it has a rating) |
| WATCHING (TV) | true | rating ≠ null | false | true | Watching (TV page) |
| WATCHED | false | true | false | false | Rated; unrated ones as "Seen, not rated" |
| NOT_INTERESTED | false | rating ≠ null | true | false | Hidden, as today |

- **Watched with no rating** stays as "seen, not rated". It shows on the Rated tab with a "Rate it" prompt, and the Rate page shows these titles **first**: you've definitely seen them, so they're the cheapest ratings to collect.
- **Not interested** stays a separate flag ("Not for me"). A stale rating on such a row is kept untouched.
- **TV Watching + progress** is unchanged.
- Ratings outside 1–3 (old data; F5) are kept as they are. Readers already treat them as unknown.
- No row is deleted and no value is changed by the migration; it only fills the new columns.

### Why picks can't change (the key idea)

`status` stays, and every write sets it from the new fields with one function:

```
legacyStatus(e) = e.notForMe ? NOT_INTERESTED
                : e.watching ? WATCHING
                : e.inQueue  ? WANT_TO_WATCH
                :              WATCHED
```

For every existing row, `legacyStatus(backfill(row)) === row.status` (tested over every status × rating combination). The new state "rated and in queue" maps to WANT_TO_WATCH with a rating, which **already exists today** (rating a title on your want list from the detail page keeps it on the list). So the recommendation code keeps reading `status` and `rating` and sees exactly the inputs it handles today. No reader changes in this feature.

## 4. Data model changes

### Prisma diff

```diff
 model User {
   ...
+  rateSkips           RateSkip[]
 }

 model WatchlistEntry {
   ...
-  status      WatchStatus  @default(WANT_TO_WATCH)
+  /// Derived: always legacyStatus(inQueue, seen, notForMe). Kept so recommendation
+  /// code and a rollback keep working. Write only through lib/entryState.ts.
+  status      WatchStatus  @default(WANT_TO_WATCH)
+  inQueue     Boolean      @default(false) @map("in_queue")
+  seen        Boolean      @default(false)
+  notForMe    Boolean      @default(false) @map("not_for_me")
   ...
 }

 model TVWatchlistEntry {
   ...
+  /// Derived, as on WatchlistEntry (WATCHING when `watching`).
   status          TVWatchStatus @default(WANT_TO_WATCH)
+  inQueue         Boolean       @default(false) @map("in_queue")
+  seen            Boolean       @default(false)
+  notForMe        Boolean       @default(false) @map("not_for_me")
+  watching        Boolean       @default(false)
   ...
 }

+/// A title the person said they haven't seen on the Rate page, so it isn't shown
+/// again. Read only by the Rate page; never by recommendations.
+model RateSkip {
+  userId    String    @map("user_id")
+  mediaType MediaKind @map("media_type")
+  tmdbId    Int       @map("tmdb_id")
+  createdAt DateTime  @default(now()) @map("created_at")
+
+  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
+
+  @@id([userId, mediaType, tmdbId])
+  @@map("rate_skips")
+}
```

Skips go in their own table on purpose: a list row would count as "on a list", and the solo recommenders exclude every listed title, which would change picks.

**Dev database:** yes. Task 2 runs `prisma db push` against `dev-clean` (`ep-royal-tooth-…`) only, then the backfill SQL below.

### Backfill SQL (dev in task 2; production by the owner)

The `WHERE` only touches rows with all new flags false, which new code never leaves behind. So it's safe to run more than once, and it never overwrites a row that new code has written.

```sql
-- 0. Look first (counts only, no personal data)
SELECT status, rating, count(*) FROM watchlist_entries GROUP BY 1, 2 ORDER BY 1, 2;
SELECT status, rating, count(*) FROM tv_watchlist_entries GROUP BY 1, 2 ORDER BY 1, 2;

BEGIN;
UPDATE watchlist_entries SET
  in_queue   = (status = 'WANT_TO_WATCH'),
  not_for_me = (status = 'NOT_INTERESTED'),
  seen       = (status = 'WATCHED' OR rating IS NOT NULL)
WHERE NOT in_queue AND NOT seen AND NOT not_for_me;

UPDATE tv_watchlist_entries SET
  in_queue   = (status IN ('WANT_TO_WATCH', 'WATCHING')),
  watching   = (status = 'WATCHING'),
  not_for_me = (status = 'NOT_INTERESTED'),
  seen       = (status = 'WATCHED' OR rating IS NOT NULL)
WHERE NOT in_queue AND NOT seen AND NOT not_for_me AND NOT watching;

-- 1. Check: both must return 0, otherwise ROLLBACK
SELECT count(*) FROM watchlist_entries WHERE status::text <>
  CASE WHEN not_for_me THEN 'NOT_INTERESTED' WHEN in_queue THEN 'WANT_TO_WATCH' ELSE 'WATCHED' END;
SELECT count(*) FROM tv_watchlist_entries WHERE status::text <>
  CASE WHEN not_for_me THEN 'NOT_INTERESTED' WHEN watching THEN 'WATCHING'
       WHEN in_queue THEN 'WANT_TO_WATCH' ELSE 'WATCHED' END;
COMMIT;
```

### Production steps (owner-run, after task 2's PR is approved)

1. Check `DATABASE_URL` points at production (`ep-rough-art-…`) **in your own terminal only**; agents never do this.
2. `npx prisma db push` (adds the columns and the `rate_skips` table; nothing is dropped). Old code ignores the new columns.
3. Run the backfill SQL above in the Neon SQL editor. Both checks must return 0.
4. Merge task 2's PR (deploys code that writes the flags and `status` together).
5. Run the backfill again: it picks up any row the old code wrote between steps 3 and 4. Until then the new code reads an all-false row as its `status` (see `entryFlags` in §5), so nothing shows wrong in between.

### Rollback

- **Code:** redeploy the previous production deployment. `status` is always valid, so old code works unchanged.
- **Data lost on rollback:** only "seen" on a queued, unrated title (it becomes plain Want to watch). Ratings, queue and not-interested are all kept in `status` + `rating`.
- **Schema:** to remove fully, `ALTER TABLE watchlist_entries DROP COLUMN in_queue, DROP COLUMN seen, DROP COLUMN not_for_me;` (TV: also `watching`), and `DROP TABLE rate_skips;`. Nothing else depends on them.

## 5. API changes

### Shared helper: `lib/entryState.ts` (pure, tested)
- `entryFlags(row)`: the row's flags; when all are false (not yet backfilled) derives them from `status` + `rating`.
- `applyChange(flags, change)`: applies a requested change and the §3 rules; returns the new flags, or `"delete"` when nothing is left.
- `legacyStatus(flags)`: the `status` to store alongside.
- `entryWriteData(flags)`: `{ inQueue, seen, notForMe, [watching], status }` for Prisma. **Every** write to a list row goes through this, so `status` can't drift.

### `GET /api/watchlist` and `GET /api/tv/watchlist`
- New `?list=queue|rated|notForMe` (and TV `watching`). `rated` returns rows with `seen = true` (rated first, then "seen, not rated"); `queue` returns `inQueue = true`.
- `?status=` keeps working unchanged until the UI stops using it (task 8), so clients can move one at a time.
- Each entry also returns `inQueue`, `seen`, `notForMe` (TV: `watching`).

### `POST /api/watchlist`, `POST /api/tv/watchlist` (create)
- New optional booleans `inQueue`, `seen`, `notForMe`, `watching` (TV), plus `rating` (1–3) and `review`. `status` still accepted and translated to flags (old clients).
- Movie POST on an existing row keeps answering 400; TV POST keeps upserting but **merges** flags instead of overwriting rating/progress with nulls.
- Validation: `rating` must be 1, 2 or 3 (today `parseRating` allows 1–5; every client sends 1–3). Booleans must be real booleans.

### `PATCH /api/watchlist/[id]`, `PATCH /api/tv/watchlist/[id]`
- Same new fields. Response: `{ entry }`, or `{ deleted: true }` when the change leaves nothing (rule in §3).
- `watchedAt` (movies) is set when `seen` turns true, cleared when it turns false.

### Rate page
- `GET /api/rate/queue?cursor=<opaque>` → `{ items: [{ mediaType, id, title, posterPath, year }], nextCursor }`, 20 per page. Sources, in order:
  1. Your own "seen, not rated" titles.
  2. TMDB recommendations for your most recent ♥ / 👍 titles (up to 5 seeds per page, one call each).
  3. Well-known titles: TMDB discover sorted by vote count, movies and TV.
  Movies and TV come from the same sources and are ordered by one "likely seen" score (vote count, ranked within its type), with no fixed movie/TV ratio. Excludes anything already on a list (any flag) or skipped.
- `POST /api/rate/skip` `{ mediaType, tmdbId }` → 204. `DELETE /api/rate/skip` with the same body undoes it.
- Rating from the Rate page uses the normal create / PATCH routes with `{ rating }`.

### Onboarding (`/api/onboarding`)
Picks are ratings already (WATCHED + rating 3). It switches to `entryWriteData` (seen + ♥); the stored `status` and `rating` are identical.

### Auth and authorization
All routes need a session (401 otherwise). Rows are read and written only where `userId = session user` (404 for another user's row, as today). `rate_skips` rows are keyed by the session user only.

## 6. Recommendation parity

Every reader of `status` / `rating`, what it reads, and why it can't change:

| Reader | Reads | After this feature |
|---|---|---|
| `lib/pairTaste.ts` `entrySignal` / `buildTasteProfile` | rating (1–3 wins), else status signal | Same `status` + `rating` values |
| `lib/pairPool.ts` `isOpen`, `excludedKeys`, wants, `watchingKeys`, `lovesOf` | status (WANT_TO_WATCH / WATCHING open), rating = 3 | Same |
| `lib/pairPoolLoader.ts` `loadPoolPerson` (Watch together picks, Decide) | selects status, rating | Unchanged query |
| `lib/watchTogetherShelves.ts` `buildShelves`, `freshSeeds` | status WANT_TO_WATCH / NOT_INTERESTED, rating 2–3 | Same |
| `app/api/watch-together/[userId]` | status, rating → shelves | Unchanged query |
| `app/api/movies/recommended`, `app/api/tv/recommended` | rating ≠ null (seeds, genre weights, 👎 genres); excludes every listed title | Same; Rate page skips aren't list rows |
| `app/api/mood-picks` | WANT_TO_WATCH → want list; anything else excluded | Same |
| `app/api/movies/contextual` | count of rating ≥ 2 | Same |
| `app/(main)/what-to-watch` hidden set | status not WANT_TO_WATCH / WATCHING | Same (`status` still returned) |
| `lib/posterCard.ts` `isOnList`, `statusChip` | status | UI only; chips move to flags in task 6 |
| Onboarding | writes WATCHED + 3 | Writes the same values |

**New input the readers may now see more often:** WANT_TO_WATCH with a rating (rated and queued). It already occurs today and every reader already handles it (rating drives taste; status drives queue and exclusion). It is a new *user action*, not new logic.

**Golden tests (task 1, before any change):** fixtures for two people covering every status × rating combination (including NOT_INTERESTED with a rating, WANT_TO_WATCH with a rating, TV WATCHING with progress, and ratings 0, 4, 999, null). Snapshot the output of: `buildTasteProfile`, `excludedKeys`, `buildPairPool` (fake fetchers), `buildShelves`, `freshSeeds`, `ratingsNudge`, and the `mood-picks`, `movies/recommended`, `tv/recommended` and `movies/contextual` routes (with `vi.mock` for `lib/db.ts` and `lib/tmdb.ts`, as in `app/api/discover/page-param.test.ts`). Task 2 adds: the same fixtures put through `backfill → entryFlags → legacyStatus` must give the same rows and the same snapshots.

## 7. UX flow

All screens go to the **designer**, building on PR #190 option D (Trailer · 👎 · 👍 · ♥ · + Add on one row). Starting points only:

### Lists pages
- **My Movies** (`/watchlist`): tabs **Queue** | **Rated**. Rated is grouped or filterable by ♥ / 👍 / 👎, then "Seen, not rated" with a Rate prompt. A rated title in the queue shows on both tabs with a small "Rewatch" marker in Queue.
- **My TV** (`/tv/watching`): **Watching** | **Queue** | **Rated** (Finished becomes Rated).
- Empty states: Queue "Nothing queued. Add titles with + Queue." Rated "Nothing rated yet. Rate a few to sharpen your picks" with a link to the Rate page. Loading and error states reuse `Skeleton` / `ErrorState`.

### Poster card (PR #190) and PosterCard quick actions
- The thumbs set the rating; tapping the selected thumb clears it. The "+" becomes **+ Queue** / **✓ Queued**, independent of the thumbs.
- Rating a queued title keeps it queued, and the toast offers **"Watched it? Take it off your queue"** (one tap). Rewatches stay where the owner put them.
- "Not for me" stays available, placement up to the designer.
- PosterCard corner: ✓ means queued; a small ♥/👍/👎 badge shows your rating.

### Detail page
`DetailRating` keeps its thumbs; the watchlist action becomes the same Queue toggle.

### Onboarding
Same picks. Wording: "Pick films you love" stays; afterwards a link "Rate more on the Rate page".

### Rate page (`/rate`, new)
- One title at a time, poster large, title and year. Buttons: 👎 👍 ♥ and **Haven't seen**. Optional "+ Queue" on the side for "haven't seen, but want to".
- Each tap saves and moves on immediately (optimistic), with **Undo** for the last one.
- Counter: "12 rated" this session, and the `ratingsNudge` target ("Rate 3 more for better picks") when below 10.
- Phone first: thumb-reachable buttons at the bottom, works at 360px; keyboard shortcuts 1 / 2 / 3 / space on desktop.
- States: loading (poster skeleton), empty ("You've rated everything we can think of. Check back later."), error (retry).
- Entry points: nav, Rated tab empty state, onboarding finish, the Watch together "rate a few titles" nudge.

## 8. Security notes

- Untrusted input: all request bodies and query strings. Validate `rating` ∈ {1, 2, 3}, booleans as booleans, `mediaType` ∈ {movie, tv}, `tmdbId` and ids as positive integers, `list` against a fixed set, the cursor as an opaque value that is parsed and bounded (no raw SQL or TMDB parameters from it).
- Ownership: every read and write is scoped to the session user; PATCH/DELETE check the row's `userId` first (as today).
- Rate queue makes TMDB calls: cap them per request (≤ 5 recommendation seeds + 2 discover pages) so one page load can't fan out.
- `rate_skips` is private to its user and never returned for anyone else. Watch together shows only what it shows today.
- No new env vars, secrets or services.

## 9. Open questions for the owner

1. **Rating a queued title:** keep it queued and offer "Take it off your queue" in the toast (recommended), or remove it from the queue automatically? Example: you rate *Heat* ♥ after watching it from your queue. Recommended: it stays until you tap the toast, so a rewatch with Laura isn't lost.
2. **Rate page in the nav:** its own tab ("Rate"), or under My Movies / My TV? Recommended: its own tab while you're building up ratings; it can move later.
3. **Seen, not rated:** keep showing these on Rated with a "Rate it" prompt (recommended), or fold them into the Rate page only?

Defaults above are used if there's no answer; none blocks tasks 1–4.

## 10. Note for the Recommendation Lead

This changes **no recommendation logic**. It adds a Rate page that will produce more ratings (more signal), and makes "rated and queued" (WANT_TO_WATCH + rating) more common. The engine can later read the new `seen` / `inQueue` flags directly (e.g. queued rewatches as positive signal), but that's a lead decision, not part of this work.

## 11. Task breakdown

Order: safety first (golden tests → schema + migration on dev → API → UI → Rate page). Each task is one PR.

### Task 1: Golden tests for today's picks
- **What:** fixtures and snapshot tests from §6, on current `main`, no app code changes. Extract tiny pure helpers only if a route can't be tested through `vi.mock`.
- **Touches:** `lib/__fixtures__/listEntries.ts` (new), `lib/recoParity.test.ts` (new), possibly `app/api/mood-picks/*.test.ts`, `app/api/movies/recommended/*.test.ts`, `app/api/tv/recommended/*.test.ts`.
- **Done when:** `npm test` passes in CI with snapshot tests covering every reader in §6, and every status × rating combination is in the fixtures.
- **After:** none. **Model:** Sonnet.

### Task 2: Schema, backfill and the entry-state helper (dev database)
- **What:** Prisma diff from §4; `lib/entryState.ts` with tests (every status × rating round-trips through `legacyStatus`; rules in §3; all-false rows derive from status); every existing write (`app/api/watchlist/*`, `app/api/tv/watchlist/*`, `app/api/onboarding`) goes through `entryWriteData` with **no change to request or response shapes**. Golden tests re-run through backfill. **Allowed:** `prisma db push` and the backfill SQL against `dev-clean` (`ep-royal-tooth-…`) only. PR body includes the production steps from §4 for the owner.
- **Touches:** `prisma/schema.prisma`, `lib/entryState.ts` (+ test), the five route files above, `scripts/backfill-entry-flags.sql` (new).
- **Done when:** on the preview, adding, rating, marking watched and not-interested behave exactly as on production; on dev, both backfill checks return 0; golden snapshots unchanged.
- **After:** task 1. **Model:** Opus (migration safety).

### Task 3: List API takes and returns the new fields
- **What:** §5 changes: `list=` filter, new body fields, merge on TV POST, `{ deleted: true }`, rating limited to 1–3, `watchedAt` rule. `status` still accepted and returned.
- **Touches:** `app/api/watchlist/route.ts`, `app/api/watchlist/[id]/route.ts`, `app/api/tv/watchlist/route.ts`, `app/api/tv/watchlist/[id]/route.ts`, `lib/validation.ts`, route tests.
- **Done when:** on the preview, a title can be rated and queued at once (via the existing detail page, then visible with `?list=rated` and `?list=queue`); removing the queue from an unseen title deletes it; old `?status=` calls still work; golden snapshots unchanged.
- **After:** task 2. **Model:** Sonnet.

### Task 4: Design (designer, with #184)
- **What:** screens from §7 on real screenshots at 390px and 1280px: lists tabs, poster card + PosterCard quick actions on top of PR #190 option D, detail page, Rate page (all states). Answers the §9 placement questions visually.
- **Touches:** `docs/design/213-rate-or-queue/` only.
- **Done when:** the owner approves a design.
- **After:** none (can run in parallel with tasks 1–3). **Model:** Opus (designer).

### Task 5: Lists pages: Queue / Rated
- **What:** `/watchlist` tabs Queue | Rated; `/tv/watching` Watching | Queue | Rated; chips from flags; empty states. (Tabs are page state today, not URLs, so there's nothing to redirect.)
- **Touches:** `app/(main)/watchlist/page.tsx`, `app/(main)/tv/watching/page.tsx`, `lib/posterCard.ts` (+ test), `components/ui/PosterCard.tsx`.
- **Done when:** on the preview, a rated + queued title shows on both tabs; "seen, not rated" titles show on Rated with a Rate prompt; TV progress unchanged.
- **After:** tasks 3 and 4. **Model:** Sonnet.

### Task 6: Poster card, quick actions and detail page
- **What:** thumbs and + Queue as independent controls (on PR #190's card if merged, else on today's modals); toast "Take it off your queue"; `lib/myEntries.ts` and `lib/detailRating.ts` use flags; the old "+" menu's status picker goes (per #190).
- **Touches:** `components/movies/MovieDetailModal.tsx`, `components/tv/TVShowDetailModal.tsx`, `components/movies/MovieWatchlistAction.tsx`, `components/tv/TVWatchlistAction.tsx`, `components/ui/PosterCard.tsx`, `lib/detailRating.ts`, `lib/myEntries.ts` (+ tests). Conflicts with #190's build task: run after it, or fold together.
- **Done when:** on the preview, rating a queued title keeps it queued and the toast removes it on tap; rating an unlisted title adds it as rated, not queued; "Not for me" still hides it from What to Watch.
- **After:** tasks 3, 4 and #190's build. **Model:** Sonnet.

### Task 7: Rate page
- **What:** `/rate` page, `GET /api/rate/queue`, `POST`/`DELETE /api/rate/skip`, nav link, entry points from §7. Queue building is a pure function (`lib/rateQueue.ts`) with tests (order, exclusions, no fixed movie/TV ratio, call caps).
- **Touches:** `app/(main)/rate/page.tsx` (new), `app/api/rate/queue/route.ts`, `app/api/rate/skip/route.ts` (new), `lib/rateQueue.ts` (+ test), `lib/navLinks.ts`, `e2e/` smoke test.
- **Done when:** on the preview at 390px, a dev-login user can rate 10 titles in under a minute; skipped titles don't come back after reload; rated titles appear on Rated; nothing already on a list is shown.
- **After:** tasks 3 and 4 (and 5 for the Rated link). **Model:** Sonnet, Opus for the queue ordering if the design leaves it open.

### Task 8: Move remaining clients off `?status=`
- **What:** search, new releases, What to Watch, movie/TV detail modals use `?list=` / flags. `status` stays in the database and in responses.
- **Touches:** `app/(main)/search/page.tsx`, `app/(main)/new-releases/page.tsx`, `app/(main)/what-to-watch/page.tsx`, `components/movies/MovieDetailModal.tsx`, `components/tv/TVShowDetailModal.tsx`.
- **Done when:** no client code passes `?status=`; golden snapshots unchanged; pages behave as before on the preview.
- **After:** tasks 5 and 6. **Model:** Sonnet.

### Task 9 (later, optional): Drop `status`
- **What:** after at least a week in production with no drift (backfill check query returns 0), move the readers in §6 to `entryFlags` + `legacyStatus` in memory, then drop the column. Golden tests guard it. Needs owner approval and an owner-run production step. **Overnight** work, not daytime.
- **After:** task 8. **Model:** Opus.

### Parallel safety
Tasks 1 and 4 can run together. Tasks 5, 6 and 7 touch different files except `components/ui/PosterCard.tsx` (5 and 6): run 5 before 6.
