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

## Round 1 (planned, not run): which approach for pair picks
- **Source:** PR #207, `docs/research/recommendation-design-study.md` §5–§7. Waiting on the owner's approval of the study.
- **Hypotheses and pass marks (from the study):** ≥ 2/3 of unseen picks good for both; 0 "bad" from either person; reasons right for ≥ 10/12 picks for each person; seen rate ≤ 25%.
- **Arms:** A (Discover-pair), B (shared threads), D (hybrid); 12 pair picks each, shuffled into one unlabelled sheet.
- **Sample:** the owner and Laura, about 36 marks each (good / meh / bad / seen), about 10 minutes.
- **Needs first:** phase 2 tooling (export script, thread map, generator, scorer), see `state.md`.
- **Caveat:** with 12 picks per arm, 8/12 vs 5/12 is not a significant difference (Fisher's exact p ≈ 0.41). Treat round 1 as a filter, not a verdict.
