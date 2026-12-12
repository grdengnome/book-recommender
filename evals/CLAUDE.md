# evals/: measuring quality

Loaded when you work in this folder. **Update this file in the same PR as any change to how evals run or score.** Usage and every setting are in `evals/README.md`.

## Principles

- **Evals are how we know, not what we feel (3.1).** A prompt, model or engine-logic change ships only after its eval holds or improves.
- **The bar is set before looking (3.8, 3.16).** Write the pass mark in the plan or PR before running.
  - The readiness bar is in `docs/quality/readiness-bar.md`.
  - Unproven hard rules count as misses (3.9), and so does a pick whose catalog lookup failed, until the scoring is rerun.
- **A fair comparison (3.15):**
  - The current engine runs on the same readers, the same day, next to the new version.
  - The readers are a mix of weak and strong.
  - Read the per-reader split (better / worse / same) and the 95% range next to the totals: a difference whose range crosses zero is "can't tell yet", not a win or a loss (3.20).
- **Held-out readers stay held out (3.17).** Tuning readers are studied; held-out readers only grade. Never use held-out readers to shape the vocabulary, the starter set or a prompt.
- **The judge is independent:**
  - It is a stronger model than the picker, calibrated against planted picks: clear cases (9 of 10) and close calls (13 of 15, graded twice; 3.21).
  - At decision runs (stage 8, Gate 3, a judge change, each checkpoint; off otherwise, to save spend), a second judge re-grades a seeded random sample of about 40 picks (`SECOND_JUDGE=14`); its agreement is read adjusted for chance (Cohen's kappa, pass mark 0.6), never as a raw percentage, since two graders agree often by luck when most picks are good.
  - Read both as smoke tests, not proof: 15 close calls catch a broken judge but can't vouch for a good one, and kappa on about 40 picks moves with one or two disagreements (read its range and the weak-picks count too).
  - It is checked against real readers (D3b, 3.22): it must rank a reader's loved book above their disliked one in at least 60% of pairs, above chance, and do better with the right reader's profile than a wrong one. The Goodreads data stays outside the repo.
  - Versions of the judge are compared in a frozen, two-stage bake-off (`docs/quality/judge-bakeoff-plan.md`): screened on D3b's test readers, the winner confirmed on the untouched reserve readers. Today's judge stays the default until a confirmed winner replaces it in its own PR.
  - It never sees our own tags or summaries (6.26).
  - Rerun `calibrate.mts` when the judge's model or instructions change.

## Spending

Paid runs come out of a $25 a month ceiling, not a target (3.16).

- **Smoke test first.** Run the heaviest 1–2 readers and check their time and cost before the rest (3.14).
- **Cap every paid run** with `MAX_USD`, and give an estimate before asking Grim. Scoring is capped too (`score.mts` and the calibration scripts; the default is in `evals/README.md`); a big scoring, such as stage 8's, gets its own cap after an estimate.
- **Use the cheapest tier that answers the question:**
  - free code measures always
  - narrow subsets to test a hypothesis
  - full runs only for decisions and milestones (3.6, 3.16)
- **Nothing paid is bought twice.** Judge and baseline answers are cached (3.12). Don't bypass the cache without a reason.
- **Grim runs paid evals** in his Codespace unless he says otherwise.

## Case sets

- Each set is one file in `cases/`. **Never edit a frozen set.** New readers go in a new set file, so past results stay comparable (14.5).
- Record every finding in `docs/quality/eval-log.md`, with what changed and why.
