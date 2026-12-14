# D3c plan: how much do scores move by luck?

> **Status:** Frozen · Written and approved by Grim on Dec 13, 2026, **before any run** (decisions 3.20, 3.25). Rules, settings and pass marks don't change after the first run; a change needs a new dated section and counts as a new test.

**Why:** stage 8 compares the new book-index engine with today's engine. A difference only counts if it's bigger than luck. This check runs today's engine twice with nothing changed, so every difference between the two runs is luck. It measures:
- how much luck there is;
- where it comes from (the engine picking differently, or the judge grading differently);
- how many readers stage 8 needs to catch the margin.

**The margin (decision 3.25):** 10 points both ways.
- A drop of 10 or more points in good+ picks is a real loss.
- The engine must still beat plain Claude by at least 10 points.

## What runs
Everything runs the same day, on `main`, with default settings, on all 21 `profile-v1` readers.

1. **Engine run A,** smoke-tested first on 2 readers (`SMOKE=2`), then resumed. **Engine run B** follows straight after.
2. **Three scorings:**
   - **A** as usual, with plain Claude (`BASELINE=1`). Plain Claude's picks are remembered from earlier runs.
   - **B** with `NO_CACHE=1`. Every grade is asked afresh, as in a real comparison: a reader who got the same books twice still gets a fresh grade.
   - **A again** with `NO_CACHE=1` (the "regrade"). Same books, fresh grades, so it shows the judge's luck alone.
   - The second judge is off.
   - **The scorings run in this order, and A is never rescored after the regrade.** A fresh answer replaces the remembered one, so rescoring A afterwards would copy the regrade's grades.
3. **The report** (`evals/noise.mts`) reads the three scored files. It is free.

## Pass marks: are the measurements sound?
- **Same vs same:** A vs B's 95% range includes zero.
- **Judge alone:** A vs the regrade's 95% range includes zero.

If either fails, its numbers are not used for sizing. We look for the cause (a leak, a setting, or the 1-in-20 chance) and rerun once.

## Reported (the numbers stage 8 needs, not pass/fail)
- **Spread:** how far a reader's share of good+ picks moves between A and B (the standard deviation, in points), with a 95% range from resampling readers.
- **Readers needed** for stage 8 to catch a 10-point drop.
  - Calculated as (2.8 × spread ÷ 10)², which gives 95% confidence and an 80% chance of catching a real drop. It is shown with its range and rounded up.
  - **For context only, the plain-Claude rule:** each run's lead over plain Claude with its range, and the readers needed for the lead's range to clear zero when the true lead is 10 points. The rule itself is unchanged: the readiness bar reads the lead itself (≥10 points), as it did on Nov 7. Note that an engine whose true lead is exactly 10 passes that rule only about half the time, whatever the reader count. Stage 8's reader count comes from the drop margin above.
- **The split:**
  - The judge's share of the luck is the regrade's spread squared over A vs B's spread squared; the engine's share is the rest.
  - Also reported: how often the judge gave the same grade twice, and how many books each reader got in both runs.
- **Readers needed if every pick is graded twice** and the grades averaged. This shows whether repeat grading is cheaper than more readers.

## What it decides
1. The number of readers for test readers v2 and stage 8, rounded up, because 21 readers give a rough estimate.
2. Whether stage 8 grades each pick twice.

Grim reads the results with context, not only the numbers (decision 3.25).

## Limits
- **A floor, not a ceiling.** Two copies of one engine agree more than two different engines do: different engines can suit different readers. Stage 8's real spread may be larger.
- **A rough estimate.** With 21 readers the spread is only known to about ±30%.
- **The judge's known limits apply** (3.24): it measures picks that are good in general, not proof that a pick is personal to the reader.

## Cost
About $9.50: two engine runs at about $3.20 each, and three scorings at about $1 each. Plain Claude's picks, and their grades where nothing changed, are remembered. Each step is capped with `MAX_USD` as a safety net.

## Result (Dec 13, added after the run)
- **Soundness:** A vs B passed. The judge-alone check failed on the first regrade (4 readers changed, all down; no leak found). Per the rule above, it ran once more and passed.
- **Sizing:** about 43 readers graded once, about 31 graded twice (from the passing rerun; the failed regrade's numbers aren't used). The judge's share of the luck is about half or more (59%).
- **Decided:** about 60 new held-out readers, every pick graded twice (decision 3.26). Full numbers are in the eval log (Dec 13). The whole check cost $13.64, over the $9.50 estimate: the smoke readers were the costliest, plain Claude was graded fresh, and the regrade ran twice.
