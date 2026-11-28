# Recommendation Lead: decisions

Newest first. Status: **proposed** (waiting on the owner), **approved**, or **superseded** (link the replacement). Inherited decisions were made by the owner before this lead existed.

## 2026-11-28: The Recommendation Lead takes over the design study and the recommendations reference
- **Status:** approved (owner, #208)
- **Why:** recommendation work is the top priority, and the owner wants one place for that thinking instead of relays through the coordinator.
- **Covers:** #206 and its study PR #207; `docs/recommendations.md` and the engine spec (PR #202); the Watch together matching issues (#193, #197, #198, #205) and #199.

## 2026-11-28: Test before building; no quick patches (inherited)
- **Status:** approved (owner, #206)
- **Why:** bad pair picks came from TMDB recommendation noise, genre-only scoring ("Drama matches everything") and a popular-titles fill. Patching one cause at a time risks regressions; the owner stopped #205 for that reason.
- **What it means:** options study first (#206), hypotheses and pass marks fixed before testing, blind review rounds with the owner and Laura, then build with golden tests, a regression gate, a "what changed" report and flags.

## 2026-11-28: One integrated engine (inherited)
- **Status:** approved (owner, #199)
- **Why:** today Discover, the new-user feed, mood picks, pair picks, Decide and More like this each recommend differently. The owner wants consistent, tunable picks everywhere, and lessons learnt once.
- **Note:** the study (#206) supersedes #202's build order until the owner decides; #202's engine layout still applies.

## 2026-11-28: Agents never read production data (inherited)
- **Status:** approved (owner; CLAUDE.md Trust rules)
- **What it means:** the owner runs a read-only export of their and Laura's ratings; only counts are committed.

## Earlier: Movies vs TV mix comes from shared traits, not quotas (inherited)
- **Status:** approved (owner)
- **Why:** movies and TV are one catalogue judged on the same traits (time available, tone, quality). The owner rejected forced alternation and a hidden 50/50 quota at the pool-building stage: "we don't force to show tv shows or movies just because we have two content types". Report the split as an outcome in evals, not a target.
