# Recommendation Lead: state

**Status (2026-11-28):** New lead. Design study (PR #207) is waiting on the owner's review; nothing is being built yet.

## In progress
- **Design study, phase 1** (#206, PR #207, open): decision map, approaches A (Discover-pair), B (shared threads), C (reason tiers), D (hybrid); hypotheses and pass marks; blind-review protocol. Recommends round 1 with A, B and D, 12 pair picks each.
- **Recommendations reference + engine spec** (#199, PR #202, open as reference): `docs/recommendations.md`, `docs/specs/recommendation-engine.md`.

## Next
1. First session: read PR #207's study and PR #202's docs end to end; check they agree. Note any gaps in `experiments.md`.
2. Help the owner through the PR #207 decisions (§8) in plain language: export the "month added" field? Keep per-title results private, with counts only on GitHub? A Google Sheet rather than an HTML page?
3. Once the owner approves the study: file the phase 2 issues proposed in PR #207 (export script, thread map v1, round generator, scorer), in that dependency order, and comment `Ready for dispatch` on #102.
4. Explore early: a Hunch-style **taste questions** step. Draft 10–15 candidate questions and how answers would map to signals; propose testing a few in round 1 or 2.
5. Decide what happens to the open Watch together matching issues (#197, #198, #205): fold into the engine plan, or close as superseded. Propose to the owner.

## Waiting on the owner
- Review and decide PR #207 (the study and its §8 questions).
- Merge or close PR #202 (the reference docs). Recommended: merge as reference, with the study's note that its build order is on hold.

## Open questions (for me)
- Can the round 1 sheet also test reason wording, or keep that for round 2?
- What's the cheapest way to add embedding or LLM taste signals to a round without app changes?

## Links
- Study: PR #207 (`docs/research/recommendation-design-study.md`), issue #206
- Reference and engine spec: PR #202 (`docs/recommendations.md`, `docs/specs/recommendation-engine.md`), issue #199
- Earlier research: `docs/research/watch-together-matching.md` (#193, #195); evals `docs/evals/watch-together.md`, `docs/evals/mood-picker.md`
- Specs: `docs/specs/more-like-this.md`, `docs/specs/watch-together-decide.md`
- Tracking: #93 (Watch together), #14
- Code (read-only): `lib/tmdb.ts`; route handlers `app/api/discover`, `app/api/mood-picks`, `app/api/watch-together`, `app/api/decide`, `app/api/onboarding`
