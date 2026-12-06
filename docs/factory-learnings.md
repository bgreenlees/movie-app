# Factory learnings

What the factory has learned the hard way, so it isn't learned twice. Blameless: each entry names the cause and the fix, not the culprit.

**How to use this file**
- **Add an entry** whenever something goes wrong, surprises the owner, or costs a rework round. Keep it to the five fields below.
- **Prefer an automatic guard** (a script, test, hook or CI check) over a written rule. Written rules alone were repeatedly skipped (see L1).
- **Run a short retro when a project wraps:** what worked, what to change. Add the lessons here.
- Live state (what's in flight, what's waiting) stays in the Factory state issue #102, not here.

Entry format: **What happened** · **Why** · **What we changed** · **Where it's enforced** · **Links**

---

## Workers and the build loop

### L1. Workers stopped without opening a PR (2026-11-28 → 2026-12-03)
- **What happened:** workers finished the code, ran `/security-review`, and stopped. No PR. It happened at least 8 times (#150, #181, #186, #217, #220, #221 and others); each needed a manual resume.
- **Why:** the skill's report looks like a final answer. A bold rule in `worker.md` ("the last step is always `gh pr create`") didn't change the behaviour.
- **What we changed:** a `Stop` hook blocks a worker from finishing on a branch with no PR (escape hatch for genuinely blocked work; gives up after 3 blocks). Workers no longer run `/security-review`; the reviewer does.
- **Where it's enforced:** `.claude/settings.json`, `scripts/factory/worker-stop-hook.sh` (+ test).
- **Links:** #227, PR #240. Since then workers have opened their PRs unprompted.

### L2. Agents branched from a stale local `main` (2026-11-27)
- **What happened:** a worker built on code ~30 PRs old.
- **Why:** new worktrees branch from the local main checkout, which hadn't been pulled.
- **What we changed:** `git -C ~/orca/movie-app pull --ff-only` before every dispatch, now done by the script.
- **Where it's enforced:** `dispatch.sh` (`sync_main`) fast-forwards the main checkout before it creates any new worktree. It stops with a message if that checkout is not on `main` or cannot fast-forward. Skipped for `--in` resumes and `--dry-run`. `scripts/factory/dispatch.test.sh` checks it with a fake `git` (#277).

### L3. Two coordinators double-launched the same issue (2026-11-28)
- **Why:** two coordinator sessions open at once.
- **What we changed:** only one coordinator; check `orca agent list` before dispatching.
- **Where it's enforced:** runbook habit. Leftover edits were archived to `archive/worker-167-2` on 2026-12-05.

### L4. Shell quirk: no dispatches launched (2026-12-02)
- **What happened:** a loop over `"219 worker"` style strings launched nothing.
- **Why:** zsh doesn't split unquoted variables the way bash does.
- **What we changed:** call `dispatch.sh` once per launch with explicit arguments.
- **Where it's enforced:** coordinator habit.

## Production and data

### L5. Missing production tables broke the Rate page and Decide (2026-12-02)
- **What happened:** the live Rate page returned 500 on every load (`rate_skips` missing); Watch together's Decide had been failing too (`decide_sessions` missing). The owner found it, not us.
- **Why:** a hand-run production schema step skipped the new table, and the coordinator checked the code's schema instead of the live database before saying "no production step needed". Every check (unit, e2e, verifier) ran against the dev database, which had the tables.
- **What we changed:** applied the additive-only diff to production (owner-approved one-off). Added a post-merge live-site error check. Schema-changing merges print a reminder to compare production.
- **Where it's enforced:** `scripts/factory/prod-check.sh --wait` after every merge (runbook); its schema reminder.
- **Links:** #239, PR #241.

### L6. `prisma db push` on production would delete tables (2026-12-02)
- **What happened:** a dry run showed `db push` would DROP `news_cache` and `price_cache` (in production, not in `schema.prisma`).
- **What we changed:** never run `db push` against production as-is; use `prisma migrate diff` from production to the schema, remove any DROP, apply in one transaction.
- **Where it's enforced:** `prod-check.sh` reminder text; Factory state #102 gotchas. *Open question for the owner: keep or drop those two tables.*

### L7. "Live" was reported before anyone looked at live (2026-12-02)
- **Why:** verification stopped at local checks.
- **What we changed:** before telling the owner something is live, the coordinator runs `prod-check.sh` and looks at the live page (owner's browser via Orca, or the live HTML/CSS when the screen is locked).
- **Where it's enforced:** runbook "After every merge".

## Design and owner decisions

### L8. A design was built that the owner never approved (2026-12-02)
- **What happened:** the one-title-at-a-time Rate page shipped from a design PR the owner hadn't approved; handover notes said they had.
- **What we changed:** a recorded "yes" per screen before any build. Picking one screen isn't approval of the others.
- **Where it's enforced:** designer briefs end with "owner approves before any build"; approvals are recorded as a PR comment before merge.

### L9. Inventing new UI instead of reusing the app's own (2026-12-02)
- **What happened:** two custom Rate-page designs before reusing the poster grid and card. Owner: "a waste of effort".
- **What we changed:** new pages reuse existing components by default; a designer only for genuinely new interactions.
- **Where it's enforced:** `.claude/agents/designer.md` ("Reuse before inventing").

### L10. Changing an approved design on a checker's opinion (2026-12-04)
- **What happened:** the verifier said the desktop title sheet felt "boxed-in"; the coordinator started a full-screen change the owner hadn't asked for ("I asked a question").
- **What we changed:** checkers' opinions on approved designs go to the owner as a question with options. Only defects get fixed without asking.
- **Where it's enforced:** coordinator habit.

### L11. A divider was "verified" but invisible (2026-12-04)
- **What happened:** the ♥ | + divider shipped at 1.2:1 contrast. The verifier checked it existed, not that it could be seen.
- **What we changed:** measure contrast (≥ 3:1 for lines and icons, ≥ 4.5:1 for text).
- **Where it's enforced:** `components/ui/dividerContrast.test.ts` (fails below 3:1), style guide rule 33a, `verifier.md`.
- **Links:** #253, PR #257.

### L12. Contact sheets get far better owner feedback (2026-12-04)
- **What worked:** showing a design across ~10 deliberately varied real titles. The owner: "so much more engaged".
- **Where it's enforced:** standard part of design briefs; `docs/design/style-guide.md` is the house style, and screenshot tests lock it in.
- **Links:** PR #246, #259 / PR #265.

### L13. Links that land on someone else's site (2026-12-04)
- **What happened:** "Watch on X" fell back to TMDB/JustWatch pages.
- **What we changed:** a link opens the service itself or isn't a link (plain label). Every URL was clicked in a real browser.
- **Where it's enforced:** `lib/watchLinks.test.ts` (no themoviedb.org or justwatch.com URLs).
- **Links:** #254, PR #258.

## Usage and pacing

### L14. Launching near the limit kills work (2026-11-26, 2026-11-27)
- **What happened:** credits ran out mid-task and killed two workers; three launches at 82% ran a session to 100%.
- **What we changed:** launches reserve their typical cost and are refused past 95%; at most one Opus agent; `usage.sh watch` tells workers to commit at 85%.
- **Where it's enforced:** `scripts/factory/usage.sh` gate in `dispatch.sh`.

## Visibility for the owner

### L15. The owner couldn't tell what was running (2026-12-05)
- **What happened:** Orca showed 82 worktrees, almost all finished; later, hand-written "🟢 Running" names went stale within the hour.
- **Why:** finished workspaces were never removed, and status was put in names instead of a status field.
- **What we changed:** removed 69 finished worktrees; name by the work (`#<issue> <task> · <role>`) with linked issue/PR; status in Orca's status field, set by scripts; cleanup on merge.
- **Where it's enforced:** `scripts/factory/dispatch.sh`, `status.sh`, `cleanup.sh`, `relabel.sh`; runbook "After every merge".
- **Links:** #267, PR #266, PR #269.

### L16. Lessons were scattered across four places (2026-12-05)
- **What we changed:** this file. Rules stay where they're enforced; the story and the "why" live here.

## Models

### L17. An overnight queue script relaunched the same job (2026-12-06)
- **What happened:** a coordinator-written queue loop retried `dispatch.sh` until it saw "launched". A resume (`--in`) prints "resumed", so the loop kept resuming the #203 job every minute; two agents ended up working in the same worktree (no conflicting pushes; the duplicate was told to stop).
- **Why:** the loop matched one success word instead of the script's exit status.
- **What we changed:** queue loops check `dispatch.sh`'s exit status (or both "launched" and "resumed"), never one word of output. Since #203, the agent count matches by worktree path, so duplicates in one folder are visible.
- **Where it's enforced:** coordinator habit. *Candidate: a `dispatch.sh --queue` mode with that logic built in.*

### L18. Haiku vs Sonnet overnight trial (2026-12-05/06)
- **What we did:** every overnight worker ran on Haiku 5.5, with Sonnet reviewers; issue #228 was solved twice in parallel (Haiku #281, Sonnet #280) for a head-to-head.
- **Results:**

  | Job | Model | CI first try | Review | Notes |
  |---|---|---|---|---|
  | #228 TV save race | Haiku (#281) | yes | changes needed (correct 4, tests 5, scope 4, clarity 3) | missed the delete-branch retry; best tests |
  | #228 TV save race | Sonnet (#280) | yes | approve (5, 4, 5, 4) | added Haiku's extra test; awaiting owner OK to merge |
  | upload-artifact v7 + minimatch | Haiku (#279) | yes | approve (correct 5, completeness 3) | correctly left minimatch to Dependabot's own PR |
  | dispatch pulls main | Haiku (#283) | yes | approve (4, 4, 5, 4) | one judgement-call suggestion |
  | factory fixes rebase/trim | Haiku (#203) | yes | coordinator-checked; tests pass | handled a messy rebase and found a `null` crash |

  All PRs opened within minutes; every CI run passed first time.
- **Lesson:** Haiku is fast and reliable on mechanical, well-checked work (dependency bumps, small scripts, rebases with tests), and writes good tests. It missed a subtle case in concurrency logic that Sonnet caught. Reviewers stayed on Sonnet throughout.
- **Rule from here:** Haiku for mechanical jobs with a strong automatic check (dependency bumps, small script/doc changes, copy fixes); Sonnet for logic, data and security; Sonnet (or Opus) for reviewers and verifiers.
- **Where it's enforced:** `docs/factory.md` Cost controls (model choice).
