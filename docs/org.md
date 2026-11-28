# How the factory is organised

The owner runs What's Up Next like a small company with an exec team. This page says **who decides what**. How work gets built (the agents, gates and scripts) is in [`docs/factory.md`](factory.md).

Adopted 2026-11-28 (issue #208). Before this, the coordinator acted as a general contractor: it did all the thinking and handed pieces to specialists. That made its conversation long and expensive, and detail got lost in relays.

## Structure

```
Owner (CEO)
 └── Chief of Staff (the coordinator session on main)
      ├── Recommendation Lead        ← first lead, 2026-11-28
      ├── (Design Lead)              ← likely next
      ├── (Marketing Lead)           ← later
      └── shared build pipeline: planner · researcher · designer · worker · reviewer · verifier
```

- **Owner (CEO).** Sets direction, approves anything users will see, holds production credentials and data.
- **Chief of Staff (CoS).** The coordinator. Runs the shared build pipeline (dispatch, gates, merges), shares out the budget, settles conflicts, and sends the owner a daily digest. It does not do domain thinking or design ([no design by the coordinator](factory.md#roles)).
- **Leads.** Direct reports to the owner, each owning one domain's thinking: the questions, the experiments, the specs. A lead is a long-lived *role*, run as short, restartable sessions that keep their memory in documents (see [State documents](#state-documents)). A lead does not write app code and does not merge.
- **Specialists.** The existing factory roles (`.claude/agents/*.md`). They take one issue each, whoever filed it.

Leads report to the owner, not to the CoS. The CoS is a peer who runs shared services (budget, pipeline, merges), not a manager.

## Decision rights

| Decision | Lead alone | CoS alone | Needs the owner |
|---|---|---|---|
| What to investigate next in its domain; hypotheses, experiment design | ✅ | | |
| Its own docs (`docs/leads/<lead>/*`, its domain reference doc) | ✅ (via a docs PR the CoS merges after a read) | | |
| Filing issues in its domain (Factory task template) | ✅ | | |
| Which issue gets a slot, when, on which model | | ✅ | |
| Merging a PR that passed the gates | | ✅ | |
| Pipeline process, scripts, gates | | proposes in a PR | ✅ approves |
| **Strategy**: a domain's goal, what to build next, dropping a direction | proposes | | ✅ |
| **Anything users will see**: new or changed screens, wording, which recommendations appear | proposes (spec, sample, mockup) | | ✅ approves the spec or the test result |
| **Anything touching data**: schema changes, user data, exports, privacy | proposes | | ✅ (and only the owner touches production) |
| Spending beyond its budget share | asks the CoS | ✅ within the window | ✅ if it means pausing other work |
| Adding, removing or re-chartering a lead | | proposes | ✅ |

Rule of thumb: **a lead decides how to find the answer; the owner decides what ships.** When in doubt, the lead writes the decision down in `decisions.md` as "proposed" and asks.

How to ask the owner: plain language, a recommendation first, and examples instead of jargon (e.g. "I'd use option A: picks both of you rated 4+, like *Arrival*. OK?"). Batch questions; don't drip them.

## Shared build pipeline

There is **one** pipeline and **one** set of gates for everyone.

1. A lead writes a spec (or study) as a docs PR, then files issues with the **Factory task** template (Goal, Scope, Done when, files touched, depends on, role, model, checks, daytime/overnight).
2. The lead tells the CoS an issue is ready: a comment on the Factory state issue (#102), `Ready for dispatch: #N (role, model, daytime|overnight)`.
3. The CoS dispatches it with `scripts/factory/dispatch.sh` when a slot and budget allow, in the priority order the owner set.
4. Gates are unchanged: `ci` + `e2e`, then reviewer and/or verifier per [Cost controls](factory.md#cost-controls) rule 3.
5. **The CoS merges.** Leads never merge, push to `main` or change the gates.
6. The lead reviews the result against its spec (reading the PR or the preview) and records what it learned.

A lead can do small research itself, inside its own session (reading code, docs, the web). Anything that needs a separate agent goes through step 2, so the budget stays visible.

## Budget

The budget is the owner's plan usage per 5-hour window, read by `scripts/factory/usage.sh` (never by asking the owner). Pacing follows the even line: launch new work only while session % is at or below a line that rises from about 15% at the window's reset to 95% at its end.

| Who | Share of a window (daytime) | Notes |
|---|---|---|
| Owner-facing sessions: the Chief of Staff **or** a lead | ≤ 25% combined | Both run on Opus. The owner usually works with one at a time, so they share one allowance; whichever the owner is talking to uses it. Short replies; restart from docs rather than letting a conversation grow long. |
| Pipeline work (specialists) | the rest | the CoS orders the queue; a lead's issues get the priority the owner gave its domain |

- A lead checks `scripts/factory/usage.sh` when it starts and before any long piece of work. Above the even line, it finishes the current thought, saves its state and stops.
- A lead session on Opus **counts as the one Opus slot** (`MAX_OPUS=1`) only while it is **actively working**; an open, idle session costs nothing and blocks nothing. The launch command in [factory.md](factory.md#leads-launch-and-resume) writes the marker file so `dispatch.sh` sees it. (The Chief of Staff's own session is not counted.)
- Overnight, the CoS's pacer runs the queued pipeline work; leads don't run overnight unless the owner asks.
- Shares are a starting point. The CoS reports actual use in the digest, and the owner changes them.

## Conflicts

Conflicts go to the **CoS first**: two leads wanting the same slot, overlapping files, one domain's change affecting another's (e.g. a recommendation change that alters a screen the Design Lead owns).

The CoS resolves what it can with facts: order, sequencing, splitting files, the owner's stated priorities. Only a **real trade-off** goes to the owner, framed as one question with the options, the cost of each and a recommendation. "Which first, A or B?" when both fit in today's budget is not a trade-off; the CoS just picks.

## Daily digest

The CoS sends the owner **one digest per day**, as a dated comment on the Factory state issue (#102), `Digest YYYY-MM-DD`, and repeats it as its first message when the owner next opens the coordinator session. At most about 15 lines:

1. Usage line (`scripts/factory/usage.sh`), and each lead's share used.
2. **Shipped** (merged, with a one-line "what you'll notice").
3. **Waiting on you**: each decision as a plain-language question with a recommendation.
4. **Each lead in one line**, copied from the top of its `state.md`.
5. **Next**: what runs next, daytime and overnight.

No digest on a day with nothing to report; say so in one line instead.

## State documents

Every lead keeps its memory in documents under `docs/leads/<lead>/`, so a session can be closed at any point and a fresh one picks up from the docs alone. Required files (copy `docs/leads/TEMPLATE/`):

| File | What it holds | Updated |
|---|---|---|
| `charter.md` | mission, scope, decision rights, boundaries, constraints | rarely; changes need the owner |
| `decisions.md` | dated log: decision, why, who decided, status (proposed / approved / superseded) | when a decision is made or proposed |
| `state.md` | one-line status, in progress, next, waiting on the owner, open questions, links | **every session, before stopping** |
| domain logs (e.g. `experiments.md`) | the lead's working record (experiments, findings, sources) | as work happens |

Rules:
- **Read on start, update on stop.** A session starts by reading its charter, state and recent decisions; it ends by updating `state.md` (and the others if they changed) and pushing them.
- **Restartable.** Nothing important lives only in a conversation. If it isn't in the docs, the next session won't know it.
- **Short.** `state.md` stays under about a page; finished work moves to `decisions.md` or the domain log.
- **Docs reach `main` by PR.** Each lead keeps one open state PR (branch `lead/<lead>`), updated every session. The CoS merges it after a read (docs-only PRs get the CoS's own read, per Cost controls).
- No secrets, no production data, no personal data beyond first names the owner already uses (e.g. "Laura").

## When to add a lead

Add a lead when a domain needs **ongoing judgement across many issues**, not just one big feature (that's a planner spec). Signs: the CoS keeps relaying the same domain's questions; the owner wants a single person to talk to about it; decisions in it keep getting re-made.

| Candidate | When | Why |
|---|---|---|
| **Design Lead** | likely next | the design system, screen consistency, the designer queue |
| **Marketing / growth Lead** | later, near launch | store listing, landing page, onboarding funnel |
| **CTO-style lead** | open gap | architecture, security posture, dependencies, the factory itself. Today these sit with the CoS (overnight work) and periodic researcher audits; no one owns technical direction day to day. |

To add one: the CoS proposes a charter in a docs PR (copy `docs/leads/TEMPLATE/`), the owner approves it, then the lead's agent file goes in `.claude/agents/<lead>-lead.md` and a row in the table above.
