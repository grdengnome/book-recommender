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
  - Stage 8's margin is 10 points both ways (3.25): a drop of 10+ is a real loss, and the engine must beat plain Claude by 10+. The bar is the first verdict; every result also gets a written read (which readers and books changed and why, where a drop concentrates, the trade-off with less famous picks, the judge's limits). Arguing against the bar takes a written reason and Grim's call.
  - A "real" verdict marked **fragile** (3.27) means few readers changed and luck gives a split like it 1 time in 20 or more: it counts as "not yet clear". Never act on it alone: if a decision depends on it (stage 8, keeping or undoing a change), regrade once, the cheaper rerun; otherwise leave it, with no reruns by reflex. A genuine change on a small test often shows as fragile, so don't call it noise either.
  - The scorecard's "real drop" or "real gain" only means the range clears zero. A loss in the 3.25 sense needs a drop of 10 or more: a "real drop" of 4 points is real but under the margin.
  - How many readers that needs comes from the noise check (D3c, `docs/quality/d3c-noise-plan.md`, `noise.mts`): about 60 new held-out readers, every pick graded twice (3.26). One run's relevance moves by several points on luck alone, so never read a single run's score as a trend.
- **Held-out readers stay held out (3.17, 3.28).** Tuning readers are studied; held-out readers only grade. Never use held-out readers to shape the vocabulary, the starter set, the index's depth or a prompt.
  - Read sets only through `evals/sets.mjs`; a new script that studies single readers calls `assertTuningOnly`. The test blocks any other way in.
  - Claude reads held-out results as totals and slices of 5+ readers only, never reader by reader. If a decision ever needs a per-reader read, those readers become tuning: copy them into a new tuning set and freeze a new held-out version without them.
  - Never try to read `cases/heldout-*`, `results/heldout-*` or held-out traces, including through scripts written to get round the permission block. The dev server prints no book titles or searches for held-out requests, and the local search log skips them (`lib/trace/heldOutQuiet.ts`), but don't ask for the server terminal during held-out runs: Grim sends only the runner's terminal. The only writer of `cases/heldout-*` is `evals/promote.mjs`, which writes a set only when every drafting check passes (`evals/readers/check-drafts.mts`, plan checks 1–6) and freezes it only after a passing pilot check, the planted-flaws record and Grim's review (`REVIEWED=1` is his to set, never Claude's); drafts live in `evals/drafts/` until then. Enforced by `tests/reader-kit.test.mts` and `tests/eval-split.test.mts`.
- **The judge is independent:**
  - It is a stronger model than the picker, calibrated against planted picks, with pass marks of 9 of 10 clear cases and 13 of 15 close calls, graded twice (3.21).
  - At decision runs (stage 8, Gate 3, a judge change, each checkpoint; off otherwise, to save spend), a second judge re-grades a seeded random sample of about 40 picks (`SECOND_JUDGE=14`); its agreement is read adjusted for chance (Cohen's kappa, pass mark 0.6), never as a raw percentage, since two graders agree often by luck when most picks are good.
  - Read both as smoke tests, not proof: 15 close calls catch a broken judge but can't vouch for a good one, and kappa on about 40 picks moves with one or two disagreements (read its range and the weak-picks count too).
  - It was checked against real readers (D3b, 3.22). The pass marks were ranking a reader's loved book above their disliked one in at least 60% of pairs, above chance, and doing better with the right reader's profile than a wrong one. Today's judge passed the first two and missed the third; that miss is accepted as a documented limit (3.24, below). The Goodreads data stays outside the repo.
  - Versions of the judge were compared in frozen bake-offs (`docs/quality/judge-bakeoff-plan.md`, `docs/quality/judge-hybrid-plan.md`). None beat today's judge, so it stays the baseline and judge work is closed (3.23, 3.24). Reopen only on 3.24's trigger, in a new frozen plan; the reserve readers are still untouched.
  - It never sees our own tags or summaries (6.26).
  - Rerun `calibrate.mts` when the judge's model or instructions change.

## What the judge can and can't tell you (3.22, 3.24)

- **Can:** separate bad picks from great ones (close calls 15/15), read the reader's profile, and grade without chasing famous books. Use it for pass/fail checks and to spot regressions.
- **Can't (not shown):** that a book suits *this* reader rather than any fan of the genre. On real readers it scored 62%, below a "higher Goodreads average" baseline (67%), and a stranger's profile did as well.
- **Read with care:** it grades generously (a third of pairs tie, mostly at "good"), and its real-reader test used title lists only, poorer than our briefs.
- **So:** a higher relevance score means "better picks in general", not "more personal". Personalization is judged at the friend test.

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

## The tag trial (6.31, 6.32)

- Tune the tagger's instructions on the practice books only. The review books are never read for tuning, and the 20 sealed books aren't tagged or read until the one check at the 500-book pilot (6.32).
- Don't show Grim whose word is whose, or any score, before he has finished a review. The AI reviewer goes after him, never counts towards Gate 1, and isn't relied on: it was too generous against his marks.
- Compare tagging models by his saved marks (`tags/marks.mts`), never by how often they agree with each other. Don't edit the saved answer sheet by hand.

## Case sets

- Each set is one file in `cases/`. **Never edit a frozen set.** New readers go in a new set file, so past results stay comparable (14.5).
- Record every finding in `docs/quality/eval-log.md`, with what changed and why.
