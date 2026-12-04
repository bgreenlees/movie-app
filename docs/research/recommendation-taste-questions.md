# Taste questions: first draft

Recommendation Lead, 2026-11-28. Draft for discussion, not a spec. Nothing here changes the app.

## Why ask questions at all

Ratings say *which* titles someone liked. They say little about the things that most often make a
pick wrong for a particular night or a particular couple:
- hard limits ("no horror, ever", "no subtitles after 9pm")
- appetite for the obscure ("hidden gems" vs "the ones everyone talks about"; hypothesis H4 in the
  study)
- how much commitment they want (a 90-minute film vs a 6-season show)
- how a couple settles a choice (both must love it, or one loves it and the other is fine)

**Why not copy Hunch directly.** Hunch asked oddball questions ("beach or mountains?") and learned
how answers correlated with taste across millions of users. We have two users, so there's nothing
to learn correlations from. Every question here has to map **directly** to a signal the engine
already has or could have (a filter, a weight, a thread). The Hunch part we keep is the feel:
quick, fun, one tap each, under 2 minutes.

## Draft questions (15)

| # | Question (one tap) | Answers | Maps to | Decision it informs (study §3) |
|---|---|---|---|---|
| Q1 | Pick the one you'd rather watch tonight: *Trumbo* or *If I Stay*? (and 4 more pairs like this) | A / B / neither | thread affinity (true stories vs teen drama…), from contrasts chosen to split threads | 4 taste representation |
| Q2 | A great film you've never heard of, or a great film everyone's talking about? | gem / famous / either | strength of the hidden-gem bonus | 2 quality and novelty (H4) |
| Q3 | Subtitles? | happy / only if it's really good / no | language filter (today guessed from liked titles) | 13 context |
| Q4 | Black and white or pre-1970 films? | love them / sometimes / rarely | era modifier (T4) | 4, 11 |
| Q5 | Anything you never want to see? | horror · gore · sexual violence · animal harm · war · none | hard excludes (keyword vetoes) | 10 negatives |
| Q6 | On a weeknight, how long can it be? | < 100 min / ~2 h / anything / an episode | runtime filter (mood picker already has one) | 13 context |
| Q7 | A new series: how many seasons are you up for? | a mini-series / 1–2 / as many as it's good for | TV season count as a filter or penalty | 13, 14 |
| Q8 | Slow and beautiful, or tight and gripping? | slow / gripping / either | pace (TMDB keywords are weak here; may need an LLM label, see note) | 4 (T4 tone) |
| Q9 | After a long day: something light or something that makes you think? | light / think / depends | default mood | 13 |
| Q10 | Animation that isn't for kids (*Spirited Away*, *Arcane*)? | yes / sometimes / no | lifts the #201 kids/animation cap for that person | 3, 10 |
| Q11 | Rewatch a favourite, or always something new? | rewatch / new / either | rewatch slot (out of scope today) | 16 |
| Q12 | Real stories or made-up ones? | real / made-up / both | *True stories* thread prior | 4 |
| Q13 | Pair only: when you choose together, which is closer? | we both need to love it / one loves it, the other is happy / we take turns | least misery vs average vs alternating | 5 combining |
| Q14 | Pair only: one surprise pick in the row, something only one of you likes? | yes / no | "Something different" slot | 17 filter bubble |
| Q15 | Pair only: who usually gives in? | me / them / neither | fairness weight between the two people | 5 |

Notes:
- **Q1 is the most promising.** Contrast pairs of real titles (like *Trumbo* vs *If I Stay*) rate
  threads directly, work for a new user with no ratings (cold start, decision 12), and are fun.
  Each pair is chosen so the two titles differ on one thread and match on the rest. Five pairs is
  about 30 seconds.
- **Q5 and Q3 are where answers are most likely to beat ratings.** People rarely rate what they
  avoid, so ratings can't learn a hard limit until a bad pick has already happened.
- **Q8 (pace) has no clean TMDB signal.** It's the cheapest place to try an LLM or embedding label
  (open question in `state.md`), and only if the answers turn out to predict verdicts.
- **Privacy:** answers are personal. A pair reason may say "you both like true stories", never
  "Laura said no horror".

## How to test them (proposal)

Before any question changes a pick, check that its answers **predict** the verdicts:
1. **Round 1:** add a third tab to the review Sheet with the 15 questions, about 2 minutes each. The
   arms ignore the answers. Ask the questions **before** the picks so the picks can't sway the
   answers.
2. **Score:** for each question, check whether the answer lines up with that person's verdicts.
   Did "no subtitles" go with Bad marks on foreign-language picks? Did "gem" go with Good marks on
   gems (H4, split per person)? Counts only.
3. **Keep** the questions where the answer lines up with at least 2 relevant picks and contradicts
   none. Drop the rest. With 36 picks, many questions will have too few relevant picks to judge.
   That's expected, and those questions carry over to round 2.
4. **Round 2:** one arm variant uses the questions that survived (as filters or weights) against the
   same arm without them.

Hypothesis H8, fixed now: *at least 3 of the 15 questions line up with verdicts in round 1, and at
least one of them is a hard limit (Q3 or Q5).* If none lines up, questions go no further than an
onboarding nicety.

## Open
- In the app this would be an onboarding step and a "tune your picks" page. That's a change users
  see, so it's the owner's call and comes after round 2 at the earliest.
- The Q1 contrast pairs need a list of curated pairs per thread. That's thread map v1 work
  (`scripts/reco/threads.ts`).
