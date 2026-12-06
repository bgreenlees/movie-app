# Agent factory

How work flows from idea to production, and which agent does what. Role definitions live in `.claude/agents/`; shared rules are in CLAUDE.md ("Agent factory"). Who decides what (owner, Chief of Staff, leads) is in [`docs/org.md`](org.md).

## Flow
```
idea ──► issue (owner) ──► [planner: spec + task breakdown, for big features]
     ──► [designer: mockups from real screenshots, for new or redesigned screens]
     ──► worker (own worktree) ──► PR
     ──► gates: ci + e2e checks (type-check, lint, test, smoke tests) → reviewer → verifier (new UI only)
     ──► coordinator merges ──► main ──► Vercel production
```

## Roles
| Role | Writes | Tools | Default model | Runs |
|---|---|---|---|---|
| Coordinator (Chief of Staff) | merges, issues, daily digest | all | Opus, medium | always (session on `main`) |
| Lead (e.g. `recommendation-lead`) | `docs/leads/<lead>/*`, its domain docs, specs, issues | read + web + docs | Opus | owner-opened sessions; see [Leads](#leads-launch-and-resume) |
| Planner | `docs/specs/*` | read + web + docs | Opus, high | once per large feature |
| Worker | code + tests | all, in own worktree | Sonnet (Opus for design-heavy) | one per issue |
| Researcher | `docs/reviews/*`, `docs/research/*` | read + web + docs | Opus, high | spikes, reviews, audits |
| Designer | `docs/design/<issue>-<slug>/*` (screenshots, prototype, spec) | read + shell (Playwright) + write docs, never app code | Opus | one per mockup or redesign issue |
| Reviewer | review comments only | read-only | Opus, medium, fresh session | every PR |
| Verifier | pass/fail report | browser + read | Sonnet, medium | PRs that change UI |

**No design by the coordinator** (owner rule, 2026-11-28). Beyond minor layout, every mockup or screen redesign goes to a **designer** agent (`dispatch.sh <n> designer`). The designer starts from real screenshots of today's screens (Playwright at 390px and 1280px), keeps the Cinema dark design system, changes only what the issue asks, and hands a worker a spec to build from. If the budget is short, queue the design issue; don't draw it yourself.

Escalate: start at the default, and relaunch at higher effort or on Opus after a failed attempt. Stop and ask the owner after 3.

## Chief of Staff duties

The coordinator is the **Chief of Staff (CoS)** in the exec-team model ([`docs/org.md`](org.md)). On top of the runbook below:

- **Run the pipeline for the leads.** Watch #102 for `Ready for dispatch: #N` comments from leads, and dispatch in the owner's priority order. Leads don't launch agents.
- **Merge leads' state PRs** (`lead/<lead>` branches, docs only) after a read, so their docs on `main` stay current.
- **Share out the budget** per [org.md, Budget](org.md#budget), and report each lead's use in the digest.
- **Settle conflicts** between leads (slots, files, overlapping domains). Only real trade-offs go to the owner, as one question with a recommendation.
- **Daily digest:** one dated comment on #102 (`Digest YYYY-MM-DD`), repeated as the first message when the owner next opens the coordinator. Format in [org.md, Daily digest](org.md#daily-digest); each lead's line is the status line at the top of its `state.md`.
- Don't do a lead's domain thinking. Route recommendation questions to the Recommendation Lead.

## Leads: launch and resume

A lead session is opened by the **owner** (it reports to them), not dispatched per issue. Each lead has one long-lived Orca worktree, `lead-<domain>`, and keeps its state in `docs/leads/<domain>/`, so any session can be closed and a fresh one resumes from the docs.

**First time** (from the main checkout, in a terminal):
```sh
mkdir -p "${TMPDIR:-/tmp}/factory-briefs" && echo opus > "${TMPDIR:-/tmp}/factory-briefs/lead-recommendation.model"
orca worktree create --name lead-recommendation --no-parent --agent claude --model opus \
  --prompt "You are the Recommendation Lead. Read .claude/agents/recommendation-lead.md and follow its start routine."
```
The first line marks the session as Opus so `dispatch.sh` counts it against `MAX_OPUS` (a lead on Opus uses the one Opus slot).

Or in the Orca app: new worktree from `main` named `lead-recommendation`, agent Claude, model Opus, and paste the same one-line prompt (still run the first line above so the Opus slot is counted).

**Resume** (any later day): open the `lead-recommendation` worktree in Orca and start a new Claude chat with the same one-line prompt. Start a new chat rather than continuing a long one: the lead's start routine reads its docs, so a fresh chat loses nothing and costs far less. From a terminal: `orca agent launch --agent claude --model opus --worktree name:lead-recommendation --prompt "<same prompt>"`.

**Stop**: ask the lead to "save state and stop". It updates `state.md`, pushes `lead/recommendation` and updates its state PR. Then close the chat.

## Coordinator runbook

**Learnings:** `docs/factory-learnings.md` is the log of what went wrong and the guard we added for each. Add an entry whenever something surprises the owner or costs a rework round, and run a short retro when a project wraps.

The coordinator is the long-lived session on `main`. It's also the most expensive one, because it re-reads its whole conversation every turn. So **start a fresh coordinator session every day or two** (or whenever it feels slow). Nothing is lost, because the state lives in GitHub.

**Resuming (fresh session):**
1. Read CLAUDE.md and this file.
2. Read the pinned **Factory state** issue (#102): what's in flight, what's waiting on the owner, what's next, the decisions log and gotchas.
3. Check reality against it: `gh pr list`, `git worktree list`, `orca agent list --json`.
4. Run `scripts/factory/board.sh --sweep`, then read every open `owner-action` issue for owner replies since the last session and act on them. Then carry on.

**Day-to-day commands** (`scripts/factory/`):
| Command | What it does |
|---|---|
| `dispatch.sh <issue> <role> [--model M] [--pr N] [--note T] [--dry-run]` | Builds the standard brief (role file + issue + safety rules + other open PRs), picks a per-issue port (3200 + issue % 700) and launches the agent in its own Orca worktree. With `--pr N` it checks out the PR head first. Also names the worktree `#<issue> <task> · <role>`, links the issue (and PR) and sets status `in-progress` (see Naming and status). |
| `wait-pr.sh <issue>... [--interval S]` | Waits (run in background) until **every** listed issue has a PR that `Closes #N` with a finished `ci` check; prints one line per issue as each finishes. As soon as a PR is open it runs `status.sh` so the worktree shows the PR and `in-review`. `wait-pr.test.sh` checks it with a fake `gh`. |
| `status.sh <issue> <status> [--pr N] [--dry-run]` | Sets the Orca status (and PR link) on every worktree working that issue (`worker-<issue>`, `reviewer-<issue>-pr<N>`, …). Never `nereid` or `lead-*`. |
| `cleanup.sh <pr> [--dry-run]` | Removes a finished PR's worktrees. Only when no agent is running in it, it has no uncommitted changes, and its work is merged (or it's a read-only reviewer/verifier). Prints what it removed and skipped. |
| `relabel.sh [--dry-run]` | One-off: puts existing worktrees on the naming scheme. |
| `send.sh <worktree> "<subject>" <file>` | Sends follow-up instructions (e.g. review findings) to the agent in that worktree. `<worktree>` is the exact folder name, matched by worktree path (so `worker-167` never hits `worker-167-2`). `send.test.sh` checks this with a fake `orca`. |
| `board.sh <number> "<Stage>" ["<Area>"]` | Moves an issue/PR on the **progress board** (https://github.com/users/bgreenlees/projects/1): In progress on dispatch, In review when its PR opens, Waiting on you for owner decisions, Done on merge or close. Refuses to put a PR in Waiting on you; moving an issue there adds the `owner-action` label. |
| `board.sh --sweep [--dry-run]` | Moves every card whose issue or PR is closed, merged or not, to Done. `scripts/factory/board.test.sh` checks both modes against a fake `gh`. |
| `prod-check.sh [--since 15m] [--wait]` | Checks the live site for server errors. With `--wait` it waits for the production deploy of `origin/main` to succeed, then reads production request logs (HTTP 5xx) and runtime error logs through the Vercel CLI. Prints one verdict line: `prod-check: OK, 0 errors in 15m` or `prod-check: 3 × 500 on /api/rate/queue: <first error>`. Exit 0 = OK, 1 = errors, 2 = couldn't check (deploy failed, CLI/log failure: never read as OK). Read-only; never touches production env vars or the database. `--self-test` runs the verdict logic on canned data. |

**Keep the board current** (it's how the owner tracks progress): move cards with `board.sh` at every dispatch, PR, owner decision and merge; owner decisions get an `owner-action` issue so they appear in *Waiting on you*. Run `board.sh --sweep` when a session starts and after every batch, so closed work leaves the owner's column.

### The owner's column

*Waiting on you* is the owner's to-do list, so every card in it must be answerable from the card alone. Why: on 2026-12-05 the column held a raw Dependabot PR (#61) that had been closed a week earlier, and the owner couldn't tell what was being asked or whether anything was.

- **Only `owner-action` issues go there, never a PR.** To get a decision on a PR, open an owner-action issue that links it. `board.sh` refuses PRs.
- **Title = the question:** `Owner: <decision in plain words>`, e.g. `Owner: pick the homepage direction (PR #252)`.
- **Body, in this order** (#260 is a good example):
  1. **Question:** one sentence.
  2. **Recommendation:** what you'd do and why, in one or two lines.
  3. **Act in:** where the owner looks or acts: the PR, its Vercel preview link, or "decision only, reply here".
  4. **Reply with:** the short answer that unblocks you, e.g. "go with recommendations".
- **The owner answers on GitHub**, with a comment on the issue or a merge or review on the linked PR. The coordinator reads owner-action issues for new owner comments on every resume and after every batch, acts on them, closes the issue and moves the card to Done.
- **Batch small asks.** Several PRs needing the same kind of look go in one issue (like #262), not one card each.
- **Closed means Done.** A card leaves the column when its issue closes, whoever closed it; `board.sh --sweep` catches the ones that slip through.

### Dependabot PRs

Dependabot PRs never go to *Waiting on you* (CLAUDE.md: merge them once green; read the changelog first for major versions).

- **Patch and minor, `ci` green:** the coordinator merges and runs the usual after-merge steps.
- **Major:** the coordinator reads the changelog and checks whether the package is still used. Unused: dispatch a worker to remove the package, and close the Dependabot PR with a comment saying why. Breaking changes that touch our code: dispatch a worker with the changelog. No breaking changes for us and `ci` green: merge. Only a real trade-off (e.g. a big migration) becomes an owner-action issue with a recommendation.
- **Failing `ci`:** treat it as a bug and dispatch a worker; don't ask the owner.

**After every merge to `main`:** run `scripts/factory/prod-check.sh --wait` before telling the owner something is live. On 2026-12-02 the Rate page returned 500 on every load (missing `rate_skips` table) and nobody noticed until the owner tried it. A non-zero exit means: tell the owner, and open a fix issue. The Hobby plan keeps runtime logs only ~1h, so run it soon after the merge (the default window is 15m; don't pass more than `--since 1h`). If the merge changed `prisma/schema.prisma`, the script also prints a reminder: the owner must compare the production schema before/after (`prisma migrate diff`) and never `prisma db push` production as-is, because it would drop `news_cache`/`price_cache`.

**After every merge:** run `scripts/factory/prod-check.sh --wait`, then `scripts/factory/cleanup.sh <pr>` (try `--dry-run` first if unsure) to remove that PR's worktrees so Orca only shows live work. It skips `nereid`, `lead-*`, anything outside `~/orca/workspaces/movie-app/`, a worktree with a running agent, uncommitted changes, or commits that aren't in the merged PR, and prints what it removed and skipped. Why: on 2026-12-05 Orca had 82 worktrees, almost all finished, and the owner couldn't see what was running.

**When a PR opens:** `wait-pr.sh` does it for you; otherwise `scripts/factory/status.sh <issue> in-review --pr <PR>`.

**After every batch:** update the Factory state issue (in flight, waiting on owner, next up, decisions), and tick the Roadmap (#18) and the feature's tracking issue.

**New work:** use the "Factory task" issue template (Goal, Scope, Done when, files touched, depends on, role, model, checks). Anything bigger than one PR gets a **planner** spec first.

## Naming and status

What the owner sees in Orca's sidebar, and why it works that way (the usual agent-factory practice: name the work, not the agent; one ID everywhere; status in a field, not in the name; short-lived workspaces):

- **Name = the work.** `#<issue> <short task> · <role>`, e.g. `#245 Title page · build`. The role tag is `build` (worker), `review`, `verify`, `design`, `plan` or `research`. The task is the issue title, shortened to about 40 characters. Why: the issue number is the one ID shared by GitHub, the board, the branch and Orca, so you can find anything from any of them. The long-lived sessions are named by hand (`Coordinator`, `Recommendation Lead`).
- **Status = a field, never part of the name.** `dispatch.sh` sets `in-progress`; `status.sh` / `wait-pr.sh` set `in-review` and the PR link when the PR opens. Emoji prefixes like "Waiting on you" in the name go stale the moment the state changes, and nobody updates them, so don't use them.
- **Waiting on the owner stays on the GitHub board.** Orca stores any status id (`orca worktree set --workspace-status waiting-on-you` is accepted), but its sidebar only has the default columns (`todo`, `in-progress`, `in-review`, `completed`) unless the owner configures a custom one, and I couldn't confirm a custom id shows up. So a worktree waiting on the owner stays `in-review`, and the *Waiting on you* column of the progress board (`board.sh`) is the source of truth. If the owner adds a `waiting-on-you` column in Orca, `status.sh <issue> waiting-on-you` will use it.
- **Folders and branches are unchanged** (`<role>-<issue>`, `…-pr<N>`), so the other scripts, the Stop hook and `--in` keep working.
- **Short-lived:** `cleanup.sh <pr>` removes a worktree once its PR is merged. A worktree in the sidebar should mean live work.

## Cost controls

Agent time is the factory's main cost, and usage credits can run out mid-task (it happened on 2026-11-26 and killed two workers). These rules keep it in check:

1. **At most 4 agents at once.** `dispatch.sh` refuses a launch when `MAX_AGENTS` (default 4) are already working; queue the rest in the Factory state issue and launch as slots free. `--force` only for something urgent.
2. **Haiku for mechanical work, Sonnet by default.** Use `--model haiku` for jobs with a strong automatic check: dependency bumps, small script or doc changes, copy fixes (L18 in `docs/factory-learnings.md`). Logic, data and security work stays on Sonnet or Opus, and reviewers and verifiers stay on Sonnet.
   **Sonnet by default.** Workers, reviewers and verifiers default to Sonnet (designers, planners and researchers default to Opus). Use `--model opus` only for: security-sensitive code (auth, API authorization, data access), design-heavy UI built from a spec, designers, planners and researchers. **At most one Opus agent at a time** (`MAX_OPUS`, default 1): on the Pro plan two Opus workers in parallel used about a third of a 5-hour session window in 30 minutes. `dispatch.sh` records each launch's model and refuses a second Opus launch; queue it or run it on Sonnet.
3. **Right-size the checks.** A PR under ~150 changed lines that isn't security-sensitive gets **one** check: a Verifier if it changes the UI, otherwise a Reviewer. Bigger or security-sensitive PRs get both. Docs-only PRs get the coordinator's own read.
4. **Fresh coordinator sessions.** The coordinator re-reads its whole conversation every turn, so it is the single biggest cost. Start a new session at least daily, and immediately after any long batch; resume from the Factory state issue (#102).
5. **Coordinator habits:** keep replies short, wait in the background (`wait-pr.sh`), and don't pull large logs or transcripts into the conversation (read just the verdict).
6. **Interrupted work isn't lost:** resume an agent in its existing worktree with `dispatch.sh <issue> <role> --in <worktree>`.
7. **Pace against the owner's plan limits automatically.** `scripts/factory/usage.sh` reads the owner's live usage (5-hour session and weekly) from a one-word Haiku call's `rate_limit_event` (a few hundred tokens, cached for 10 minutes in `~/.claude/state/usage.json`).
   - `dispatch.sh` runs `usage.sh gate` first and refuses a launch when the session would pass 95% once this launch's typical cost is added (owner decision 2026-11-27: 70% stalled work with ~20% left; checking only the current number then let three launches at 82% run the session to 100%). The reserve is the new agent's typical cost (Opus worker ~15%, Sonnet ~5%; `USAGE_COST_OPUS` / `USAGE_COST_SONNET`) plus half the cost of each agent already working. So late in a window an Opus launch waits for the reset while cheaper Sonnet work still goes. It also refuses when the week is more than 15 points ahead of an even pace, or when the numbers can't be read (then ask the owner and use `--force`).
   - Run `scripts/factory/usage.sh watch` in the background while agents work: at 85% it tells every working worker to commit its work in progress, once per window.
   - Start every status update with `scripts/factory/usage.sh` (one line), so the owner never has to send a screenshot.
8. **Check usage:** `agent-usage 1` (per-workspace tokens today) and `/usage` in Claude Code (plan limits).

## Smoke tests and when a Verifier is still needed

`npm run e2e` (Playwright, `e2e/`) and the `e2e` CI job sign in with the dev login and click through the core flows in a real browser: login redirect, Discover, add to My Movies, What to Watch, and Watch Together picks for two connected friends. It takes about 10 seconds locally and runs on every PR, so a broken core flow fails the PR with no agent involved.

- It runs against `next dev` (dev login is off under `next start` by design), a fake TMDB (`e2e/tmdb-stub.mjs`, no TMDB key needed) and a throwaway Postgres in CI. Locally it uses `DATABASE_URL` from `.env.local` (the dev database) and deletes its `e2e-*@example.test` users afterwards. It refuses to run against the production host.
- **A Verifier is no longer needed to re-check the core flows above.** Verifiers only check what the smoke tests can't: a **new or changed screen** the tests don't cover, visual design and layout (spacing, mobile, dark/light), and anything depending on real TMDB data, real streaming services or Google sign-in.
- **A PR that adds or changes a core flow must update the smoke tests in the same PR.** A smoke-test failure is a real regression until proven otherwise: fix the app, don't loosen the test.
- Keep it small: smoke tests check "does it work end to end". Logic edge cases belong in Vitest.
- Branch protection requires both `ci` and `e2e` (checked with `gh api repos/bgreenlees/movie-app/branches/main/protection/required_status_checks`). If either is removed, the gate is advisory again.

## Visual (screenshot) tests

`e2e/visual.e2e.ts` locks in the look the owner approved in `docs/design/style-guide.md` (#259): the poster grid with every strip state and the divider (390 and 1280px, dark and light), the title page as a sheet and as a full page (390 and 1280px, dark), and the Where to watch states (a service with a link, a plain label, rent or buy). They run inside the normal `e2e` job. Why: a written style guide can't stop a later change from quietly moving a colour or a line; a failing check can.

- Fixed inputs: titles come from the fake TMDB (`e2e/tmdb-stub.mjs`), posters and logos are solid colours made by the test (no network), animations are off, and the nav (it shows the signed-in address), toasts and release years are masked or hidden. The grid uses a search (`/search?q=Stub Movie`), not Discover, because Discover shuffles.
- **Baselines are Linux-only.** Fonts and anti-aliasing differ per OS, so the committed images (`e2e/visual.e2e.ts-snapshots/*-chromium-linux.png`) are the ones CI renders, and the tests skip on macOS/Windows. To run them locally anyway: `VISUAL_ANY_OS=1 npm run e2e -- visual` (expect diffs against the Linux images).
- **Changing the look on purpose:** a PR that changes how something looks must include the updated snapshots and a line in the PR body on *why* the look changed. Update them like this:
  1. Push the change. The `e2e` job fails and uploads the `playwright-report` artifact.
  2. Download it. For each failed test, `test-results/<test>/<name>-actual.png` is the new image.
  3. Look at each one (and the `-diff.png` beside it) to confirm only the intended change moved, then copy it over `e2e/visual.e2e.ts-snapshots/<name>-chromium-linux.png`, commit, push, and wait for `e2e` to go green.
  Where Docker or Linux is available, `npx playwright test visual --update-snapshots` does the same in one step.
- A failing visual test is a real change until proven otherwise: don't loosen the tolerance (`maxDiffPixels` in `playwright.config.ts`) to get past it.

## Worker Stop hook
Workers kept stopping right after `/security-review` without opening a PR (#150, #181, #186, #217). A written rule wasn't enough, so `.claude/settings.json` registers a `Stop` hook, `scripts/factory/worker-stop-hook.sh`.
- **Scope:** it acts only in a worktree named `worker-<issue>` (what `dispatch.sh` creates) on a branch other than `main`. The coordinator, reviewers, verifiers, designers, planners, researchers and leads never match, so they are untouched.
- **What it does:** if `gh pr list --head <branch> --state all` finds no PR, the stop is blocked and the agent is told to commit, rebase, run the checks and `gh pr create`.
- **Loop guard:** after 3 blocks (`MAX_BLOCKS`) the agent may stop. A worker that is genuinely blocked writes the marker file named in the block message and stops, so it can still escalate. The hook fails open if `gh` or `jq` is missing or `gh` errors.
- **Test:** `scripts/factory/worker-stop-hook.test.sh` runs the hook against a fake `gh` (no PR blocks, PR allows, other roles untouched, cap, marker).
- Workers no longer run `/security-review`; the Reviewer's security pass covers it.

## Security layers
1. **Automated** (GitHub): secret scanning + push protection, Dependabot alerts + security updates, CodeQL, and the `ci` and `e2e` checks required by branch protection (enforced for admins).
2. **Every PR**: the Reviewer's security checklist, plus `/security-review` (run by the Reviewer, not the worker) when a PR touches auth, API routes, Prisma or env handling.
3. **Periodic**: a Researcher-run security audit of the whole app, and again before major launches (e.g. the iOS app).

## Sources this is adapted from
- Claude Code subagents: https://claude.com/blog/how-and-when-to-use-subagents-in-claude-code
- BMAD Method (separate planning and QA roles): https://github.com/bmad-code-org/BMAD-METHOD
- GitHub Spec Kit (spec → plan → tasks → implement): https://github.github.com/spec-kit/
- Subagent practices (read-only reviewers, "done = QA green", capped retries): https://www.pubnub.com/blog/best-practices-claude-code-subagents-part-two-from-prompts-to-pipelines/
- claude-code-action (automated PR review in CI): https://docs.claude.com/en/docs/claude-code/github-actions
