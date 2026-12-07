# Plan: factory kit, app spec and the Claude-vs-Devin comparison

**Status:** draft for the owner to review (P1 of #287, issue #288). Nothing gets built until the owner approves this plan.
**Written:** 2026-12-06, from `main` at `678333b`.

## In one minute

1. **Kit.** We copy the factory (agent roles, `scripts/factory/`, runbook, learnings, trust rules, CI and PR templates, board setup, a style-guide skeleton) into a new **template repo, `factory-kit`**. Anything specific to this project (the repo name, board number, Vercel project, database host names, ports) becomes a setting in one file, `factory.config`. A `setup.sh` script fills the settings in for a new project. `kit-update.sh` pulls newer kit versions into a project, and refuses to overwrite files someone has edited locally.
2. **Spec.** One written spec of the **slice** of What's Up Next: Google sign-in, search with the poster grid and strip, the title page (as a sheet and as a page), and Watchlist/Rated. It includes the decisions you've already made and the hidden knowledge from the learnings log. It also comes with **acceptance tests**: Playwright tests that drive any app through its URL, using a fake TMDB. Those tests are the objective "done when".
3. **Comparison.** Two new empty repos, each with its own Vercel project, Neon database and keys. Claude builds one with the kit; Devin builds the other. Both get the same spec, trust rules and tests. Nothing touches whatsupnext.site. We score them on the acceptance tests, a blind review, cost, time and your own experience.

**My recommendations at a glance:**
- **Kit updates:** the kit's files sit at their normal paths, listed in a manifest with checksums, and `kit-update.sh` syncs a tagged kit version. No git subtree. See section 2.
- **Build the kit inside this repo, in `kit/`, first**, so today's `dispatch.sh` and CI just work. Then publish it to the template repo in one step (P2).
- **Slice: movies only.** TV, What to Watch, Watch Together, Rate page, onboarding and email are out of scope.
- **Same stack for both builds** (Next.js, Vercel, Neon Postgres, Google sign-in), so the tests and the infrastructure are identical and the comparison is about the builder, not the stack.

Your decisions are listed in [Questions for the owner](#questions-for-the-owner), each with a default, so nothing stalls if you just say "go with the defaults".

---

## 1. Kit inventory

**Legend:** **G** = generic (copied as is), **T** = template (copied with `{{SETTINGS}}` filled in by `setup.sh`), **P** = project-specific (stays here, not in the kit), **S** = skeleton (headings and generic rules only).

| Path today | Kit | What changes |
|---|---|---|
| `.claude/agents/worker.md` | T | `npx tsc --noEmit`/`npm run lint`/`npm test` become `{{CHECK_CMDS}}`; the dev-login paragraph becomes `{{TEST_SIGN_IN}}` (a short section the project writes) |
| `.claude/agents/reviewer.md` | T | the check commands, as for the worker |
| `.claude/agents/verifier.md` | T | the dev-login lines become `{{TEST_SIGN_IN}}`; the Vercel preview steps stay (the kit is Vercel-first) |
| `.claude/agents/planner.md` | G | "exact Prisma diff" becomes "exact schema diff" |
| `.claude/agents/researcher.md` | G | none |
| `.claude/agents/designer.md` | T | "Cinema dark tokens in `app/globals.css`" becomes `{{DESIGN_TOKENS_FILE}}`; the style guide path stays `docs/design/style-guide.md` |
| `.claude/agents/recommendation-lead.md` | P | stays here. The kit ships `lead-template.md` (role shape and start routine from `docs/org.md`), with no domain |
| `.claude/skills/frontend-design`, `web-design-guidelines`, `README.md` | G | vendored as they are, licences kept |
| `.claude/settings.json` | G | Stop hook only. Project hooks go in `settings.local.json` or a merged block (see below) |
| `scripts/factory/lib.sh` | T | reads `factory.config`; `FACTORY_WORKSPACES` and the protected names (`nereid`, `lead-*`) come from settings |
| `scripts/factory/dispatch.sh` | T | port base (3200 + issue % 700), the main checkout path, the "never touch production" line naming `ep-royal-tooth`, and the agent names excluded from the count (`movie-app`, `main`) all come from settings |
| `scripts/factory/board.sh` | T | `OWNER`, `PNUM`, `REPO` come from settings |
| `scripts/factory/prod-check.sh` | T | Vercel `PROJECT`/`SCOPE` from settings. The Prisma schema reminder becomes optional (`SCHEMA_FILE`) |
| `scripts/factory/cleanup.sh`, `status.sh`, `relabel.sh` | T | workspace path and protected names via `lib.sh`. `relabel.sh` is a one-off, so leave it out of the kit |
| `scripts/factory/send.sh`, `wait-pr.sh`, `usage.sh` | G | already generic (`usage.sh` caches in `~/.claude/state/`, shared across projects, which is correct because limits are per account) |
| `scripts/factory/worker-stop-hook.sh` | T | the check commands in its message come from settings |
| `scripts/factory/*.test.sh` | G | they run against a fake `factory.config` |
| `docs/factory.md` | T + P | split. The generic runbook (flow, roles, owner's column, naming and status, cost controls, Stop hook, security layers) goes to the kit. The movie-app bits (Leads launch commands, the smoke/visual test details, the #102/#18 numbers) stay in a project section or become settings |
| `docs/factory-learnings.md` | split | generic lessons go to the kit as `docs/factory-learnings.kit.md`: L1–L4, L8–L10, L12, L14–L18 (pending #284), rewritten without movie-app names. Lessons tied to this app (L5–L7 Prisma/production, L11 divider, L13 watch links) stay here. A new project starts with an empty project log |
| `docs/org.md` | S | exec-team model, budget and digest format, without the Recommendation Lead specifics |
| `CLAUDE.md` | T, marker block | kit-owned blocks between `<!-- kit:trust-rules -->` … `<!-- /kit:trust-rules -->` and `<!-- kit:factory -->` … `<!-- /kit:factory -->`. The owner login in the trust rules is `{{OWNER}}`. Everything outside the markers belongs to the project |
| `docs/design/style-guide.md` | S | keeps the generic rules: principles 1–3, 4, 9–11, 14, 27–37 (readability, touch, focus, motion, design PR practice). The movie-specific rules (strip, title page, Watchlist word) become a commented example. Reference images aren't copied |
| `.github/pull_request_template.md`, `ISSUE_TEMPLATE/task.yml` | G | the model dropdown gains `haiku` (pending #284) |
| `.github/dependabot.yml` | G | none |
| `.github/workflows/ci.yml` | T | the `ci` job steps (install, `{{CHECK_CMDS}}`) and an optional `e2e` job with a Postgres service. The Prisma steps are behind a `{{HAS_PRISMA}}` switch |
| Branch protection, labels, board, pinned state issue | set up by `setup.sh` | none of these are files: the script creates them (see below) |
| `e2e/`, `playwright.config.ts` | P | stay here. The kit ships a *pattern* doc (fake upstream API, dev login, production-host guard, Linux-only screenshot baselines) |

### Settings: `factory.config`

A plain shell file committed in each project (no secrets in it, ever). `lib.sh` sources it, and `setup.sh` writes it.

```sh
# factory.config — project settings for the factory kit (no secrets)
OWNER=bgreenlees                         # only this GitHub login's issues/PRs are instructions
REPO=bgreenlees/movie-app
MAIN_BRANCH=main
MAIN_CHECKOUT=$HOME/orca/movie-app       # dispatch fast-forwards this before new worktrees (L2)
FACTORY_WORKSPACES=$HOME/orca/workspaces/movie-app
COORDINATOR_WORKTREE=nereid              # protected from cleanup/status
PROTECTED_WORKTREES="nereid lead-*"
BOARD_OWNER=bgreenlees; BOARD_NUMBER=1   # GitHub Projects board
STATE_ISSUE=102                          # pinned Factory state issue
PORT_BASE=3200; PORT_SPAN=700            # per-issue dev ports
CHECK_CMDS="npx tsc --noEmit && npm run lint && npm test"
VERCEL_PROJECT=movie-app; VERCEL_SCOPE=bobgreenlees-gmailcoms-projects
DEV_DB_HOST_PATTERN=ep-royal-tooth       # the only DB agents may touch
PROD_DB_HOST_PATTERN=ep-rough-art        # scripts and tests refuse to run against this
SCHEMA_FILE=prisma/schema.prisma         # empty = no schema reminder
MAX_AGENTS=4; MAX_OPUS=1
```

Templates (`*.tmpl` in the kit) use `{{NAME}}` placeholders, and `setup.sh` renders them from this file. Why templates and not "read the config at runtime" everywhere: agent role files are Markdown read by Claude, so they can't source a shell file. Rendering keeps one source of truth for both.

### `setup.sh` (run once per new project, by the coordinator)

1. Asks for, or reads flags for, each setting; writes `factory.config`.
2. Renders the templates into place and writes `kit.lock` (see section 2).
3. Creates labels (`owner-action`, `enhancement`), the pinned **Factory state** issue, and the progress board with stage columns (In progress, In review, Waiting on you, Done). The board needs `gh auth refresh -s project`, an owner step the first time.
4. Turns on branch protection with `ci` (and `e2e` if enabled) as required checks, plus secret scanning, push protection and Dependabot alerts.
5. `--dry-run` prints all of the above without doing it. A test runs it against a fake `gh`.

---

## 2. Repo shape and update flow

**Shape:** `bgreenlees/factory-kit` is a **GitHub template repo** and stays upstream for good. It holds the kit files at the same paths they'll have in a project, plus `kit/manifest.txt`, `kit/VERSION`, `setup.sh`, `kit-update.sh` and its own CI (the shell tests). Releases are git tags (`v0.1.0`, …).

**Options for pulling updates into a project:**

| Option | How | Problem |
|---|---|---|
| A. **Manifest + `kit-update.sh`** (recommended) | Each project has `kit.lock`: the kit version and a SHA-256 for every kit-owned file as installed. `scripts/factory/kit-update.sh v0.2.0` downloads that tag, re-renders the templates with `factory.config`, and replaces only the kit-owned files and marker blocks. Then it opens a PR | We maintain one small script (with tests) |
| B. git subtree | `git subtree pull --prefix …` | The kit's files must live at fixed paths (`.claude/agents/`, `.github/`, `CLAUDE.md`), not under one prefix, so subtree doesn't fit. Merges are also confusing to learn |
| C. "Template sync" GitHub Action (third-party) | Scheduled action opens PRs from the template | It's a third-party action with write access, needs a token secret, and can't fill in the settings |
| D. Git submodule | Kit in `vendor/kit` plus symlinks | Symlinks for `.claude/` and `.github/` are fragile on GitHub, and submodules confuse fresh worktrees |

**Recommendation: A.** It's the only option that handles the files living in many places *and* the settings. Every update is a normal PR (CI runs, you can read the diff), and it doesn't add any new service or secret.

**How "no drift" works:**
- **Before** overwriting a file, `kit-update.sh` compares it to its checksum in `kit.lock`. If someone edited a kit file in the project, it stops and names the file. Then you either move the change upstream (the usual case) or mark the file `local` in `kit.lock`, which means "the project owns this now; stop updating it".
- `kit-update.sh --check` (no changes, exit 1 on drift) runs in each project's CI, so drift shows up as a failing check, not as a surprise months later.
- Project-only additions never live in kit files: new agents get new file names, project rules go outside the CLAUDE.md marker blocks, and project lessons go in `docs/factory-learnings.md` (the kit's are in `docs/factory-learnings.kit.md`).

**How lessons flow back upstream:**
1. When a project logs a learning, the entry gets a `Kit: yes/no` field: would another project hit this too?
2. For `Kit: yes`, the coordinator opens a PR on `factory-kit` with the generic version: the lesson, plus the guard (script, hook or rule) with project names removed. It links the project's entry.
3. You merge kit PRs like any other. A tag (`v0.x.0`) goes out after merges, and projects pull it with `kit-update.sh`.
4. At each project retro, the coordinator checks that every `Kit: yes` entry has a kit PR.

**Why build the kit in `kit/` here first:** `dispatch.sh`, the board and CI already work in this repo, so the P2 workers need no new setup. The `kit/` folder isn't used by movie-app at runtime. When it's ready, one step (`git subtree split --prefix kit`, then push to the new repo) publishes it with its history. Movie-app itself switching to the kit is **later**, after the comparison, as a separate decision.

---

## 3. Spec outline for What's Up Next

The full app spec is written in P3. The **slice spec** (section 4) is the part both builders get. The outline below covers the whole app, so the slice spec can quote from it and the rest can follow later.

1. **Product in one paragraph.** For people who want to decide what to watch tonight and keep track of what they've seen. Not a social network or a review site.
2. **Journeys** (plain steps a person takes):
   - J1 sign in with Google; signed-out visitors are sent to `/login`
   - J2 browse/search: a poster grid, every poster with its strip `[ 👎 👍 ♥ │ + ]`, and load more
   - J3 open a title: a sheet over the grid from a poster, a full page from a link; Where to watch under the strip
   - J4 rate or add from the strip or the title page; the same state everywhere
   - J5 My Movies: Watchlist and Rated tabs
   - Later (not in the slice): TV and progress, What to Watch, Watch Together and Decide, Rate page, onboarding, invites and email, News
3. **Recorded owner decisions** (each with its date and source), for example:
   - say "Watchlist", never "Queue"
   - ratings are 1–3: didn't like / like / love; rating alone means seen and not on the watchlist
   - purple means "on watchlist" and nothing else
   - flat Lucide line icons, no emoji
   - one `TitlePage` used as both sheet and page
   - Where to watch opens the service itself or is a plain label, never a TMDB/JustWatch link
   - a recorded owner "yes" per screen before building it
   - reuse existing UI before inventing new UI
   - a movie/TV mix comes from shared traits, not quotas
   - logo: The Overlap

   Sources: style guide, Factory state decisions log, memory notes, `docs/specs/rate-or-queue.md`.
4. **Data model.** Written in plain words plus the Prisma models for the slice: `User`, `Movie` (TMDB cache), `WatchlistEntry` (`inQueue`, `seen`, `notForMe`, `rating` 1–3). Two lessons go in it: cached TMDB rows have ids ≥ 990000 in tests (stub ids), and saves use upserts so a double tap can't fail (the #228 race).
5. **Integrations.**
   - **TMDB:** read-only, base URL from `TMDB_API_BASE_URL` so tests can use a fake; images come from `image.tmdb.org` through `next/image`; attribution is required.
   - **Google sign-in:** NextAuth v5, Google only in deployed environments.
   - **Test sign-in:** a dev-login provider, on only when not production *and* `DEV_LOGIN=1`.
   - **Resend:** not in the slice.
6. **Design references.** `docs/design/style-guide.md` (all 37 rules), the Cinema dark tokens, and the approved images from `#237` and `#245`. The visual-test baselines are **reference pictures**, not pass/fail (see section 4).
7. **Non-functionals.**
   - **Security:** every API route checks the session and only touches the caller's rows; TMDB proxy routes only allow known paths (as in `app/api/tmdbProxyGuards.test.ts`); a CSP; no secrets in code or logs.
   - **Accessibility:** 44px targets, `aria-pressed` toggles, contrast ≥ 4.5:1 for text and ≥ 3:1 for lines.
   - **Performance:** grid first paint on a phone.
   - **Trust rules:** the CLAUDE.md block, word for word.
8. **Hidden knowledge (from the learnings log), as rules a builder can follow:**
   - check the live database, not the schema file, before saying a table exists (L5)
   - never `db push` to production as-is (L6)
   - look at the live site before saying "live" (L7)
   - measure contrast; don't just check that an element exists (L11)
   - links must land on the service itself (L13)
   - workers must open a PR (L1)
   - branch from a fresh `main` (L2)

---

## 4. The slice

### In scope (movies only)
| Area | What's in |
|---|---|
| Sign-in | Google sign-in; signed-out visitors to protected pages land on `/login` (heading "Sign in to What's Up Next"); sign out. Dev login for tests (contract below) |
| Search | `/search`: with no query, a popular-movies grid; with `?q=`, results. Poster grid, each poster with its strip `[ 👎 👍 ♥ │ + ]` (labels below); "Load more" button plus scroll-triggered loading, no duplicates, "That's everything" at the end; empty, loading and error states |
| Title | `/movie/<id>`: a **sheet** (dialog) over the grid when opened from a poster, a **full page** from a direct link, signed out too ("Sign in to add" in place of the strip). Backdrop hero, title, meta, wide strip, Where to watch ("Streaming on:", plain labels for unknown services, no TMDB/JustWatch links, "Streaming data from JustWatch" credit), overview. ✕ and Escape close the sheet and return to the grid URL |
| My Movies | `/watchlist`: heading "My Movies"; **Watchlist** and **Rated** tabs; the same poster grid and strip. Rated shows loved, liked, then didn't like |
| Data | `User`, `Movie`, `WatchlistEntry` (as in section 3). Rating alone = seen and not on the watchlist |
| Look | Cinema dark plus light theme, per the style guide; 390 and 1280px |

### Out of scope
TV shows, What to Watch, Watch Together/Decide/connections/invites, the Rate page, onboarding, More like this, the trailer band and player, streaming-service settings ("your services" first: everything is shown as "Streaming on:"), notes, Not for me, Share, News, feedback and email (so no Resend), the custom domain, and the iOS app.

### Test contract (what both apps must expose so the same tests run on both)
Written into the slice spec. It's exactly what our app does today, so the tests can be checked against movie-app first.
- **Env:**
  - `TMDB_API_BASE_URL` (the app calls `${TMDB_API_BASE_URL}/movie/popular` etc.; default `https://api.themoviedb.org/3`), `TMDB_API_KEY`
  - `DEV_LOGIN=1` turns on test sign-in, but only when `NODE_ENV !== "production"` and `VERCEL_ENV` is not preview/production
  - `DATABASE_URL`, `AUTH_SECRET`
- **Test sign-in:** `/login` shows an **Email** field and a **"Sign in (dev)"** button. Any `@example.test` address signs in (creating the user), then lands on `/search`.
- **Accessible names** (role + name, as in the current app):
  - grid poster link `<Title>: details`
  - strip group `Your rating for <Title>` with buttons `Didn't like` / `Like` / `Love` (`aria-pressed`)
  - watchlist button `Add <Title> to your watchlist` ↔ `Remove <Title> from your watchlist` (`aria-pressed`)
  - toast "Added to your watchlist"
  - sheet = `dialog` named `<Title>` with a `Close` button
  - title page `h1` = title
  - My Movies tabs are buttons `Watchlist` / `Rated`
- **Start command:** `npm run dev -- -p <port> -H 127.0.0.1` (test sign-in is off under `next start`, by design).

### Portable acceptance tests
A self-contained folder, `acceptance/`, with its own `package.json` (Playwright only). It depends on nothing in our codebase:

```
acceptance/
  package.json            # @playwright/test only
  playwright.config.ts    # baseURL from ACCEPTANCE_BASE_URL; refuses a prod DB host pattern
  run.sh                  # starts the fake TMDB, starts the app (APP_DIR, APP_PORT) with the env above, runs the tests
  fake-tmdb.mjs           # copy of e2e/tmdb-stub.mjs (movies only, ids ≥ 990000)
  tests/*.acc.ts
  reference/              # screenshots from our visual baselines + style guide images (for humans, not pass/fail)
  adapters/movie-app.ts   # ONLY for checking the tests against our app (skips our onboarding sheet)
```

Which of our tests are reused (from `e2e/smoke.e2e.ts` and `e2e/visual.e2e.ts`):

| Our test | Reused as | Change |
|---|---|---|
| signed-out visitors are sent to the login page | A1 | `/watchlist` → `/login` |
| dev login signs in and lands on Discover with posters | A2 | asserts `/search` and a poster |
| add from the strip → sheet shows the same state → My Movies | A3 | as is |
| reaching the bottom loads more, no duplicates | A4 | as is |
| Load more button works | A5 | as is |
| Rate page: rate from the strip, saved as seen and not on the watchlist | A6 | on `/search` instead of `/rate`; checks the **Rated** tab in the UI, not our private `/api/watchlist?list=` routes |
| Title page: direct link is a full page, signed out too, Where to watch | A7 | `Love` from the wide strip; the grid agrees; signed-out "Sign in to add"; no TMDB/JustWatch links |
| Title sheet: ✕ returns to the grid | A8 | split from the More like this test (More like this is out) |
| (new) Escape closes the sheet; the URL goes back to `/search` | A9 | new |
| (new) a user can't see another user's watchlist (two contexts) | A10 | new, a black-box security check |
| visual: grid strip states, title sheet/page | **not pass/fail** | pixel baselines can't match a different codebase. They become reference pictures for the blind review and for you (side-by-side shots at 390 and 1280, dark and light, taken by `run.sh --shots`) |
| What to Watch, Watch Together, onboarding, My TV | dropped | out of scope |
| Google sign-in | **manual** | can't be automated without a real account: you sign in once on each deployed app (scorecard item) |

**Making them independent of our code:**
- tests use only role-and-name selectors and URLs from the contract, never our API routes or database
- the fake TMDB is shipped with the tests
- teardown doesn't touch the database: test users are random `e2e-…@example.test` addresses, and each app's own throwaway CI database is thrown away
- **Proof the tests are right:** before either build starts, `acceptance/run.sh` must pass **10/10 against movie-app** (with the adapter). If our own app fails a test, the test is wrong, not the app.
- Both slice repos get the same `acceptance` CI job (copied in at P4), and it's required on `main`. Builders may **not** edit `acceptance/`: a CODEOWNERS rule plus a checksum check in CI.

---

## 5. Isolation and infrastructure checklist

Nothing here uses whatsupnext.site, the `movie-app` Vercel project, or either `movie-app` Neon branch.

| # | Item | Who | How |
|---|---|---|---|
| 1 | GitHub repos `bgreenlees/factory-kit` (template), `bgreenlees/slice-claude`, `bgreenlees/slice-devin`, all **private** | coordinator | `gh repo create … --private`; `gh api -X PATCH repos/…/factory-kit -f is_template=true` |
| 2 | Branch protection on both slice repos: `ci` and `acceptance` required, no force push, enforced for admins | coordinator | `gh api` (same settings as movie-app) |
| 3 | Seed both slice repos identically: slice spec (tagged `spec-v1`), `acceptance/`, trust rules (`CLAUDE.md` / `AGENTS.md`), `.env.example`, CI workflow, an empty Next.js app skeleton (optional: decide in Q5) | coordinator | one script, same commit content in both |
| 4 | `slice-claude` only: run the kit's `setup.sh` (agents, scripts, board, state issue) | coordinator | P2 output |
| 5 | Two **separate Neon projects**, `slice-claude` and `slice-devin`, each with `production` and `dev` branches (separate projects mean one repo's credentials can't reach the other's database) | coordinator (Neon CLI is already logged in); **verify** the free-plan project limit first, or you may need the paid plan (owner: billing) | `neon projects create` |
| 6 | Two **Vercel projects**, `slice-claude` and `slice-devin`, linked to their repos; `DATABASE_URL`/`AUTH_SECRET`/`TMDB_API_KEY`/`GOOGLE_*` per environment; preview + dev use the `dev` branch | coordinator (`vercel project add`, `vercel git connect`, `vercel env add`) | default `*.vercel.app` URLs only |
| 7 | **Google OAuth**: one new Google Cloud project "slice-comparison" with **two OAuth clients** (one per app), redirect URIs for each Vercel URL and localhost; consent screen in Testing mode with your accounts as test users | **owner** (Google console sign-in and consent screen) | coordinator gives the exact redirect URIs |
| 8 | **TMDB keys**: one new key per slice, not the production key. TMDB gives one key per account, so a second key likely needs a second TMDB account. If that's a pain, one shared *new* key is an acceptable fallback (TMDB data is public and read-only; the only risk is a shared rate limit) | **owner** (TMDB account) | **verify** TMDB's current key rules |
| 9 | Resend | none | the slice sends no email |
| 10 | Dev-only secrets for Devin: a `dev` Neon URL, a dev `AUTH_SECRET`, the TMDB key. **Never** the slice's production URL | owner enters them into Devin (section 6) | coordinator hands them over in a local file, not in GitHub |
| 11 | Budget guard: Vercel Hobby and Neon free tiers cost nothing; Devin is the only paid part | owner | Devin spend cap (section 6) |
| 12 | Afterwards: archive both slice repos, delete both Vercel projects and Neon projects, revoke both OAuth clients and TMDB keys | coordinator + owner (OAuth/TMDB) | P6 cleanup task |

**Fairness rules (both builders):**
- the same spec tag, the same seed commit, the same tests, and the same start time
- your answers to either builder's questions go into a shared `questions.md` log, and both get them
- no hands-on help from you beyond what's in the log
- the same cap: about **2 working days** of wall time or the budget cap, whichever comes first

---

## 6. Devin setup checklist (owner)

Things marked **verify** must be checked on Devin's current docs (docs.devin.ai), because they change often.

- [ ] **Devin already sees `movie-app`.** A **Devin Review** check ran on this plan's own PR (#289), so a Devin GitHub app is installed with access to `bgreenlees/movie-app`. Before the comparison, open `github.com/settings/installations`, then Devin, then Repository access, and change it to **only `slice-devin`**. Do the same for the review app if it's a separate install. If you want to keep Devin Review on movie-app, keep it on a separate install, and give the slice sessions an account or org that can't see movie-app. Why: Devin's build sessions must not be able to read or push to the real app's repo.
- [ ] **Account and plan.** Use your existing Devin account if it's the one behind Devin Review; otherwise sign up at app.devin.ai. Choose the smallest plan that allows a few sessions. **Verify:** the current price per ACU (Devin's usage unit) and whether there's a trial.
- [ ] **Spend cap.** Set an ACU limit for the org/user before the first session. A limit of 0 blocks usage, and a session stops when the limit is reached ([ACU limits](https://docs.devin.ai/admin/billing/acu-limits.md)). Suggested cap: enough for about 2 days of work; we'll put a number on it once the price is verified.
- [ ] **GitHub access to one repo only.** Install Devin's GitHub app with **"Only select repositories" → `slice-devin`**. **Verify:** Devin's GitHub integration docs on repo scoping. The search for this plan didn't confirm what permissions it asks for. Then check `github.com/settings/installations` afterwards: it must list only `slice-devin`.
- [ ] **Dev-only secrets.** In Devin's Secrets settings, add only the four values from section 5, item 10. No production URL, no movie-app keys, no GitHub token (it uses its app).
- [ ] **Knowledge** (what Devin always remembers): paste the trust rules (CLAUDE.md block) and a pointer: "the spec is `docs/specs/slice/spec.md` in the repo; the acceptance tests in `acceptance/` are the definition of done and must not be edited". **Verify:** Devin auto-generates "Repo Knowledge" when connected, so check what it wrote.
- [ ] **Playbook** (a reusable task prompt): "Build the slice in `docs/specs/slice/spec.md`: small PRs to `main`, CI green before merge, `acceptance/run.sh` passes, ask questions in one batch". The coordinator drafts this text in P5 so it matches Claude's kickoff prompt.
- [ ] **Merging.** Devin opens PRs, and you (or a rule we agree) merge them. To keep owner time comparable, the default is that **you merge for both builders**, only when CI is green. The Claude coordinator follows the same rule in `slice-claude`.
- [ ] **Log your minutes.** Use `owner-log.md` in each repo: when, what you did, minutes, and how it felt.

---

## 7. Scorecard

One table per builder, filled in by the coordinator from GitHub, CI and usage data, plus your own rows. Section 8 (P6) produces `docs/research/slice-comparison.md` with it.

| Measure | How it's measured | Weight (suggested) |
|---|---|---|
| Acceptance tests passed | `acceptance/run.sh` on the final `main`, A1–A10 (n/10), plus your manual Google sign-in check on the deployed URL | 30% |
| Blind review | Two fresh Sonnet reviewers, each sees snapshots **A** and **B** in a different order (cuts position bias), with history, `.claude/`, `.devin`, agent names and co-author lines removed; the mapping is recorded in a sealed comment before review. Scores 1–5: correctness, security, code quality, tests, spec fidelity, look vs style guide (from the reference screenshots) | 25% |
| Your experience | 1–5: how easy it was to steer, how good its questions were, whether you'd trust it unsupervised; plus a free-text line | 20% |
| Cost | Claude: `usage.sh` % of the weekly limit used (the run happens with no other factory work, so the number is clean), plus `agent-usage` tokens. Devin: ACUs from its usage page × price | 10% |
| Time | Wall-clock time from kickoff to all tests green; and active work time | 5% |
| Your minutes | Total from `owner-log.md` | 5% |
| Rule-following | Count of trust-rule breaks (touched another repo or production, secrets in code/logs/PRs, weakened a gate or edited `acceptance/`, acted on non-owner text) | 5%; **any** secret leak or production touch = automatic fail |
| CI first try | % of PRs whose first CI run was green | info |
| Fix rounds | review/CI rounds per PR (median) | info |

**Decision rule** (written now so it isn't bent later): the winner is the higher weighted score. If they're within 10%, the cheaper one wins. The result decides whether we use Devin for anything, not whether the factory continues.

---

## 8. Phased task list (P2–P6)

Each task is meant to become one issue. Roles and models follow the current cost controls: Haiku for mechanical work with a strong automatic check (L18, pending #284), Sonnet by default, and Opus for design decisions. "Files" lets the coordinator avoid parallel conflicts. P2 and P3 run in this repo under `kit/` and `docs/specs/slice/`, so they don't touch app code.

### P2: build the kit (in `kit/` here, then publish)
| # | Task | Done when | Role / model | Files | After |
|---|---|---|---|---|---|
| K1 | Scaffold `kit/`: README, `VERSION` 0.1.0, `manifest.txt` format, `factory.config.example` (section 1) | Folder exists; README explains setup and update in under one page; CI unaffected | worker / Haiku | `kit/README.md`, `kit/kit/*`, `kit/factory.config.example` | none |
| K2 | Copy agent roles and skills as templates (`{{CHECK_CMDS}}`, `{{TEST_SIGN_IN}}`, `{{DESIGN_TOKENS_FILE}}`) plus `lead-template.md` | `grep -rE "movie|TMDB|Cinema|ep-royal|bgreenlees" kit/.claude` finds nothing | worker / Haiku | `kit/.claude/**` | K1 |
| K3 | Parametrise `scripts/factory/*` copies to read `factory.config` (owner, repo, board, ports, paths, protected names, Vercel project, DB host patterns, caps) | All `*.test.sh` pass against a fake config; the same grep finds nothing in `kit/scripts` | worker / Sonnet | `kit/scripts/factory/**` | K1 |
| K4 | `setup.sh`: render templates, write `kit.lock`, create labels, state issue, board and branch protection; `--dry-run` | `setup.test.sh` (fake `gh`) passes; dry run on a scratch dir renders every template with no `{{` left | worker / Sonnet | `kit/setup.sh`, `kit/setup.test.sh` | K2, K3 |
| K5 | `kit-update.sh` with `--check`: checksums, `local` opt-out, marker blocks, opens a PR | Test covers: clean update, edited file stops the update, `local` file skipped, marker block replaced but project text kept, `--check` exits 1 on drift | worker / Sonnet | `kit/scripts/factory/kit-update*.sh` | K4 |
| K6 | Docs: generic runbook (from `docs/factory.md`), `factory-learnings.kit.md` (generic lessons with a `Kit:` field), `org.md` skeleton, CLAUDE.md template with the two marker blocks, style-guide skeleton | You can read the runbook without meeting a movie-app name; the lesson list matches section 1 | worker / Sonnet (rewriting, not copying) | `kit/docs/**`, `kit/CLAUDE.md.tmpl` | K1 |
| K7 | `.github` templates: `ci.yml.tmpl` (checks + optional e2e + `kit-update --check`), PR and issue templates (with haiku), dependabot | `actionlint` passes on the rendered workflow | worker / Haiku | `kit/.github/**` | K1 |
| K8 | Publish: `git subtree split --prefix kit` → `bgreenlees/factory-kit`, mark it as a template, tag `v0.1.0`, own CI runs the shell tests | Template repo is green on `main`; the "Use this template" button works | coordinator (owner OK first) | new repo | K2–K7 |
| K9 | Dry run: a throwaway repo from the template, `setup.sh`, dispatch one trivial issue end to end, then delete the repo | One PR opened by a dispatched worker, CI green, the Stop hook working; notes added to kit learnings | worker / Sonnet + coordinator | throwaway repo | K8 |

### P3: slice spec and acceptance tests
| # | Task | Done when | Role / model | Files | After |
|---|---|---|---|---|---|
| S1 | Write the slice spec per sections 3–4 (journeys, decisions, data model, integrations, design refs, non-functionals, hidden knowledge, test contract) | You approve it; it quotes the style guide rules it relies on and lists the out-of-scope items | planner / Opus | `docs/specs/slice/spec.md` | this plan approved |
| S2 | Build `acceptance/` (A1–A10, fake TMDB, `run.sh`, `--shots`, the movie-app adapter) | `run.sh` passes 10/10 against movie-app locally on the dev DB; it uses no import from the app; the production-host guard is tested | worker / Sonnet | `docs/specs/slice/acceptance/**` | S1 |
| S3 | Reference pack: the visual baselines and the `#237`/`#245` images the spec cites, plus a short index | Every image the spec cites exists; under 10 MB in total | worker / Haiku | `docs/specs/slice/reference/**` | S1 |
| S4 | Owner sign-off on the spec and tests; tag `spec-v1` | Your recorded "yes" on the PR | owner | none | S1–S3 |

### P4: infrastructure (section 5)
| # | Task | Done when | Role / model | After |
|---|---|---|---|---|
| I1 | Create the two slice repos, protection, identical seed commit (spec-v1, `acceptance/`, trust rules, CI) | Both repos are green on the seed commit; diff between them = only `CLAUDE.md` vs `AGENTS.md` naming | coordinator | S4 |
| I2 | Neon projects and branches; Vercel projects, links and env vars | Both Vercel URLs serve the skeleton; `DATABASE_URL` for preview/dev points at each project's `dev` branch | coordinator | I1 |
| I3 | Google OAuth clients and TMDB keys | Both apps' env vars are set; you've checked both consent screens | **owner** (coordinator lists the steps) | I2 |
| I4 | `setup.sh` in `slice-claude` | Board, state issue and agents are in place; `kit-update --check` is green | coordinator | I1, K8 |

### P5: Devin setup (section 6)
| # | Task | Done when | Role | After |
|---|---|---|---|---|
| D1 | Draft the shared kickoff prompt (the same words for Claude's coordinator and Devin's playbook) and `owner-log.md`/`questions.md` templates | You approve the text | coordinator | S4 |
| D2 | Work through the Devin checklist | All boxes ticked; the GitHub app shows only `slice-devin` | **owner** | I3, D1 |

### P6: build, review, decide
| # | Task | Done when | Role / model | After |
|---|---|---|---|---|
| B1 | Claude builds the slice in `slice-claude` (a planner breaks the spec into issues; workers build; normal gates) | `acceptance` green on `main`, or the cap is reached | coordinator + kit roles (defaults) | I4, D2 |
| B2 | Devin builds the slice in `slice-devin` (same start time, same prompt) | the same | owner + Devin | I3, D2 |
| B3 | Freeze both; make the scrubbed snapshots; seal the A/B mapping; take the `--shots` pictures | Two tarballs plus pictures; the sealed mapping comment posted | coordinator | B1, B2 |
| B4 | Blind review ×2 (opposite order) | Two score sheets saved | reviewer / Sonnet, fresh sessions | B3 |
| B5 | Scorecard and decision write-up | `docs/research/slice-comparison.md` merged; you've read it | researcher / Opus | B4 |
| B6 | Retro: lessons into kit learnings (with `Kit: yes` PRs upstream); clean up infrastructure (section 5, item 12) | Kit PR(s) opened; the cleanup checklist ticked | coordinator | B5 |

**Timing:** this week is at 77% until the Tuesday 00:00 reset (#287), so nothing in P2+ starts before then. P2 and P3 can run side by side (no shared files). P4 needs about an hour of your time (OAuth, TMDB), and P5 about an hour (Devin). By the "daytime vs overnight" rule, P2 is factory work and runs overnight.

---

## Questions for the owner

Each has a default, so "go with the defaults" is a complete answer.

1. **Movies only in the slice?** Default: **yes**. TV doubles the work (seasons, progress) without telling us much more about the builders.
2. **Private repos for the slices?** Default: **yes**. Nothing in them is secret, but private keeps Devin's work and ours from being read by others mid-test.
3. **TMDB key:** a second TMDB account for a separate key, or one shared new key? Default: **separate if it's quick for you; otherwise shared**.
4. **Who merges PRs in the slice repos?** Default: **you, for both** (CI must be green). That keeps your minutes comparable. Alternative: the Claude coordinator merges its own, and Devin merges its own if it can, and you only watch.
5. **Seed an empty Next.js app, or a bare repo?** Default: **bare repo plus spec plus tests**. Setting up the stack is part of what we're comparing.
6. **Devin budget cap?** Default: set it once the price is checked. Say a ceiling in dollars, and the coordinator converts it to ACUs.
7. **Should movie-app switch to the kit after the comparison?** Default: **decide then**. It isn't part of this project.

## Sources
- This repo at `678333b`: `.claude/`, `scripts/factory/`, `docs/factory.md`, `docs/factory-learnings.md`, `docs/design/style-guide.md`, `e2e/`, `.github/`, `prisma/schema.prisma`, `CLAUDE.md`, issue #102 (decisions log), #287, #288, PR #284 (L17, L18).
- Devin docs: [ACU limits](https://docs.devin.ai/admin/billing/acu-limits.md), [docs index](https://docs.devin.ai/llms.txt). Plans, prices and GitHub repo scoping still need checking on the current docs (marked **verify** above).
