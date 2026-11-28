# Recommendation Lead: state

**Status (2026-11-28, session 1):** Study (PR #207) and reference (PR #202) read and checked against each other: 7 gaps logged (`experiments.md`), one fixed (A's hidden movies/TV quota). Taste questions drafted. Waiting on the owner's decisions below before filing phase 2.

## In progress
- **Design study, phase 1** (#206, PR #207, open): approaches A, B, D for round 1, 12 pair picks each. Waiting on the owner.
- **Recommendations reference + engine spec** (#199, PR #202, open as reference). Stale on pair picks since #201 (G1).
- **Taste questions** draft: `docs/research/recommendation-taste-questions.md` (15 questions, H8, a measure-first plan).

## Next
1. When the owner approves the study, file the phase 2 issues in this order, then comment `Ready for dispatch` on #102:
   1. Engine task 1: Discover extracted into `lib/reco/` unchanged, with golden tests (overnight, Sonnet, reviewer). (G7)
   2. Export script `scripts/reco/export-my-ratings.ts` (owner-run, read-only; overnight, since it's not user-facing).
   3. Thread map v1 `scripts/reco/threads.ts` (+ Q1 contrast pairs if the taste tab is approved).
   4. Round generator (arms A, B, D; A imports task 1's code; A normalises per person across both types, G3; sheet with optional taste tab).
   5. Scorer (counts only; H1–H8).
2. After #202 merges: update `docs/recommendations.md` spot 4 and K3–K5 for #201 (G1), in this lead's state PR.
3. If the owner agrees: ask the Chief of Staff to close #197 and #205 as superseded (link #206), and mark #198 as blocked on rounds 1–2.
4. Phase 3 spec note: one rating scale in `profile.ts` (G6).

## Waiting on the owner (asked 2026-11-28, session 1)
1. Study §8 as recommended: include "month added"; Laura agrees before her ratings are exported; counts on GitHub, titles stay with you; a Google Sheet.
2. A winning approach may use about 100 TMDB calls the first time pair picks load (cached for a day), instead of today's 12. Decide now or after round 1? (G2)
3. Merge PR #202 as reference (I'll bring it up to date with #201 afterwards).
4. Close #197 and #205 as superseded; #198 waits.
5. Add the 2-minute taste-questions tab to round 1 (for you and Laura, measured only).
6. In-app "good pick / bad pick" buttons wait until after round 3 (G5).

## Open questions (for me)
- Can the round 1 sheet also test reason wording, or keep that for round 2? (Lean: round 2. Round 1 already measures reason accuracy.)
- Cheapest way to add embedding or LLM taste signals without app changes: try an LLM "pace/tone" label for Q8 in the generator only, if Q8 predicts verdicts.

## Links
- Study: PR #207 (`docs/research/recommendation-design-study.md`), issue #206
- Reference and engine spec: PR #202 (`docs/recommendations.md`, `docs/specs/recommendation-engine.md`), issue #199
- Taste questions: `docs/research/recommendation-taste-questions.md`
- Earlier research: `docs/research/watch-together-matching.md` (#193, #195); evals `docs/evals/watch-together.md`, `docs/evals/mood-picker.md`
- Specs: `docs/specs/more-like-this.md`, `docs/specs/watch-together-decide.md`
- Issues: #197, #198, #205 (parked); #196 closed by #201. Tracking: #93, #14
- Code (read-only): `lib/tmdb.ts`, `lib/pairPool.ts`, `lib/pairPicks.ts`; routes `app/api/movies/recommended`, `app/api/tv/recommended`, `app/api/mood-picks`, `app/api/watch-together`, `app/api/decide`, `app/api/onboarding`
