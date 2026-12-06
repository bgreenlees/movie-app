# Recommendation Lead: experiments

One entry per round, newest first. Write the hypothesis, pass marks and protocol **before** the round runs; fill in results after. Only counts go here: per-title marks stay with the owner.

Template:

```
## Round N (YYYY-MM-DD): <what it tests>
- Hypotheses and pass marks (fixed before testing): …
- Arms (blind, shuffled): …
- Sample: who judged, how many picks each
- Results (counts only): …
- Conclusion and next: …
```

## Before round 1: where the study (PR #207) and the reference (PR #202) disagree
Checked 2026-11-28 by reading both end to end against `main` 877f9a9.

| # | Gap | Effect | Proposed fix |
|---|---|---|---|
| G1 | `docs/recommendations.md` is from before #201: spot 4 still says the draw covers the whole 100-title pool, and K3–K5 are listed as open | The reference is wrong about today's pair picks | After #202 merges, a follow-up in my state PR updates spot 4 and K3–K5 (top-36 draw, kids/language caps, Drama at 1/5 weight, dislike cap, want-list vote data) |
| G2 | **Call budget.** Owner decision (#196): pair picks use 12 rec calls. Arm A is about 104 cold calls (shared with each person's own Discover cache), arm D about 164 plus profile keywords | Round 1 runs offline on the dev key, so it doesn't matter for testing. It matters if A or D wins | Ask the owner now whether a winning approach may use more calls (decision proposed below) |
| G3 | **Approach A normalises per media type.** "÷ their top score" per person *and* type gives the top movie and the top TV show the same 1.0, so movies and TV interleave about evenly whatever the evidence says | That's a hidden quota, against the movies-vs-TV rule | Normalise per person across both types together (÷ the person's top score over movies and TV). The split stays an outcome (H7). Decided, see `decisions.md` |
| G4 | The engine spec's `pair` preset and task 4 bake in #197's design (distinct-seed consensus, no `/similar`, 6 seeds). The study makes that A′, a round 2 variant only | Task 4 can't be specified until round 1 is in | Engine spec tasks 4 and 5 stay on hold. Their scope is the round 1/2 winner |
| G5 | Two ways to collect labels: the engine spec's in-app table (`RecoFeedback`, tester control, export; tasks 6, 7, 8, 11) vs the study's Google Sheet | 4–5 PRs and a schema change that the rounds don't need | Sheet for rounds 1–3. Defer tasks 6–8 and 11 until after round 3, when in-app labels become the ongoing regression gate |
| G6 | One rating, three scales: Discover ♥3/👍1, `pairTaste` ♥1.0/👍0.6/👎−1.0, study threads ♥2/👍1/👎−2/want 0.5 | Fine for one round (each arm is self-contained), a K8 trap for the engine | Phase 3 spec: one scale in `profile.ts`, with presets reweighting it |
| G7 | The study wants arm A to reproduce production Discover in `scripts/reco/arms/` (copy + golden test). The engine spec's task 1 extracts Discover into `lib/reco/` unchanged, with golden tests | A copy in scripts can drift from the real route | Do engine task 1 first (no visible change, golden tests, overnight), and have arm A import it. One implementation, and the test exercises the real code |

No gap in the privacy rules, the "Discover isn't the benchmark" correction or the movies/TV rule otherwise.

## Round 1 (planned, not run): which approach for pair picks
- **Source:** PR #207, `docs/research/recommendation-design-study.md` §5–§7. Waiting on the owner's approval of the study.
- **Hypotheses and pass marks (from the study):** ≥ 2/3 of unseen picks good for both; 0 "bad" from either person; reasons right for ≥ 10/12 picks for each person; seen rate ≤ 25%.
- **Arms:** A (Discover-pair), B (shared threads), D (hybrid); 12 pair picks each, shuffled into one unlabelled sheet.
- **Sample:** the owner and Laura, about 36 marks each (good / meh / bad / seen), about 10 minutes.
- **Proposed addition:** a third Sheet tab with 15 taste questions (~2 minutes, answered before the picks, ignored by the arms). H8: at least 3 questions line up with verdicts, at least one of them a hard limit (subtitles or "never show me"). See `docs/research/recommendation-taste-questions.md`.
- **Needs first:** phase 2 tooling (export script, thread map, generator, scorer), see `state.md`.
- **Caveat:** with 12 picks per arm, 8/12 vs 5/12 is not a significant difference (Fisher's exact p ≈ 0.41). Treat round 1 as a filter, not a verdict.
