# evals/

> **Status:** Living · How recommendation quality is measured. Last updated Dec 26, 2026 (the tag trial; Dec 21: planted flaws in rounds; Dec 17: the drafting kit and the pilot readers; Dec 15: held-out readers sealed, 3.28).

Every change to prompts, models or recommendation logic is checked against the eval set before it ships ([`evals/CLAUDE.md`](./CLAUDE.md); decision 14.3 for model changes).

- **Rubric and cases:** [`docs/quality/eval-set.md`](../docs/quality/eval-set.md) (6 dimensions, fail/weak/good/excellent). The cases themselves are data in `cases/`.
- **Findings:** [`docs/quality/eval-log.md`](../docs/quality/eval-log.md).
- **Raw output:** `evals/results/` (gitignored).

## Running an eval
One runner, `run.mjs`, sends a set of cases to the live `/api/recommend` route one at a time and prints a summary. It needs `npm run dev` running and real API keys in `.env.local`. **It costs money** (about $0.09 per case), so it's run deliberately, never automatically.

```
ENGINE_TRACE=1 npm run dev                                        # terminal 1
SET=legacy-v0 CASE_IDS=case-1,case-5 TAG_PREFIX=mytest node evals/run.mjs   # terminal 2
```

| Setting | What it does |
|---|---|
| `SET` | Which case set to run, a file in `cases/` (default `legacy-v0`) |
| `CASE_IDS` | Run only these cases, in this order (default: the whole set) |
| `TAG_PREFIX` | Tags each request, so its logs and traces are easy to find later |
| `OUT` | Results file name in `evals/results/` (default `<set>-<tag prefix>.json`) |
| `PURPOSE`, `DECISION` | Only for a held-out set (3.28): `PURPOSE=decision DECISION=stage8` (or `gate`, `checkpoint`) on the frozen set, or `PURPOSE=pilot` once before freezing (runner only). Also set on `score.mts` for a decision run |

The summary shows, per case: picks returned, server and driver time, and (with tracing on) cost and which models ran. It holds no reader data, so it can be pasted into a PR. Attempts, pick sources and pool sizes are in each request's debug trace in `.local/traces/`.

Common subsets of `legacy-v0`: the clustering cases `CASE_IDS=case-3,case-4,case-6,case-8`; the Oct 22 timing baseline `CASE_IDS=case-1,case-5,case-6,case-8,case-9,case-10`.

To try a different model for one job, set its override (for example `AI_SLOT_CARD_WRITING=...` in `.env.local`, see `lib/ai/slots.ts`), restart the dev server and run the cases; the models column confirms which models ran.

The eval jobs have their own overrides, read by the scoring scripts (they never serve readers):

| Setting | Overrides the model for |
|---|---|
| `AI_SLOT_EVAL_JUDGE` | The judge that grades each pick |
| `AI_SLOT_EVAL_SECOND_JUDGE` | The second judge that re-grades a sample, to measure agreement |
| `AI_SLOT_EVAL_BASELINE` | The plain-Claude baseline the engine is compared against |
| `AI_SLOT_EVAL_TAG_REVIEWER` | The AI reviewer that marks the tag trial's blind review after the owner, and confirms the planted wrong words |

## Scoring against the readiness bar
After a run, the judge scores it against the [readiness bar](../docs/quality/readiness-bar.md). Both commands cost money and need the API key; neither needs the dev server. `--env-file=.env.local` loads the key: the dev server reads `.env.local` by itself, standalone scripts don't.

```
node --env-file=.env.local --import ./tests/support/resolve.mts evals/calibrate.mts                 # once per judge model, about $0.20
CAL_SET=judge-close-calls REPEAT=2 MAX_USD=1 node --env-file=.env.local --import ./tests/support/resolve.mts evals/calibrate.mts   # the close calls, about $0.80
RUNS=profile-v1-run1.json BASELINE=1 node --env-file=.env.local --import ./tests/support/resolve.mts evals/score.mts
```

- **The card check** (`judge/cardCheck.ts`, decision 2.26) reads each engine card in full (hook, why, angle, mood word) against the catalog facts and flags claims they contradict, plus whether a heads-up about a gap was warranted. When it runs, it decides the "card errors" count; the main judge still reads only the one-line "why", so the plain-Claude comparison stays about the books.
- `compare-cards.mts` tests a change to the card writer on the same picks, without rerunning the engine: it replays a past run's card-writing requests (from its debug traces) with today's card instructions and has the card check read old and new cards side by side (`RUN=profile-v1-run1.json TAG_PREFIX=run1 node --env-file=.env.local --import ./tests/support/resolve.mts evals/compare-cards.mts`; `ONLY=` limits readers). A controlled before/after for about a third of the cost of a fresh run.
- **Paid answers are remembered** (`evals/results/cache/`, gitignored): an identical question to the judge (same judge version and model, brief, checks, picks and catalog facts) or to plain Claude (same brief, model and prompt) is answered from memory for free. Rescoring after an engine change only pays for readers whose picks changed, and unchanged picks can't change grade by chance. `NO_CACHE=1` asks the judge afresh (to measure its own randomness) while plain Claude's answers stay fixed; calibration always asks afresh. An answer from the judge or the card check given while a Hardcover lookup or a description fetch had failed isn't remembered. Catalog facts are remembered under a fingerprint of `evals/judge/catalog.ts`, so any change to that file looks every book up again, and the judge is asked again wherever the facts changed (Hardcover reader counts change daily). Run one scoring at a time. The scorecard's "Judge answers paid for" row shows new vs remembered.
- **Catalog facts are saved too** (`facts.json` in the same folder) and reused while the lookup rules (`judge/catalog.ts`) are unchanged, so a rescore sees exactly the same evidence (Hardcover's reader counts drift daily) and skips the slow lookups. `REFRESH_FACTS=1` looks every book up again.
- `check-lookups.mts` (free, no model calls) re-runs the catalog lookup for every pick in a scored file and lists books that changed, were newly found, or were lost: run it after any change to the lookup rules (`SCORED=<file>-scored.json node --env-file=.env.local --import ./tests/support/resolve.mts evals/check-lookups.mts`). The bar: no book found before is lost.
- If Hardcover's lookup fails for more than 1 in 10 picks, the rows that lean on its tags and reader counts (preferences, non-obvious) miss as "evidence incomplete".
- Out of API credit, scoring stops at once with a clear message; answers already paid for are remembered, so the rerun after a top-up only pays for the rest.
- `calibrate.mts` has the judge score planted picks (rerun it whenever the judge's model or instructions change; the scorecard says when it's stale). Two sets in `calibration/`, picked with `CAL_SET`:
  - `judge-calibration` (the default): 10 clear misses and clear greats; at least 9 must land right. Writes `results/calibration.json`.
  - `judge-close-calls`: 15 close calls (5 near-misses, 5 books that just fit, 5 lesser-known great fits), with the right bucket written first and confirmed blind; at least 13 must land right (decision 3.21). Writes `results/calibration-judge-close-calls.json`.
  - `REPEAT` grades every pick that many times, afresh; it defaults to the set's `rounds` (2 for close calls, which can't pass on one). Every round must reach the pass mark. The printout shows how often the judge gave the same grade twice (its own wobble, which the noise check builds on) and the misses by kind, so a judge that underrates lesser-known books shows even when it passes. Calibration always asks afresh, and `MAX_USD` caps it.
  - Read a close-call pass as a smoke test for a broken or biased judge, not an accuracy estimate: 15 items can't vouch for a good one. Likewise, a kappa pass whose range dips below 0.6 is "consistent with" substantial agreement, and the weak-picks count is the more direct signal.
- `score.mts` looks up every pick's catalog facts (Open Library, plus Hardcover's genre and mood tags and reader counts when `HARDCOVER_API_TOKEN` is set; a failed Hardcover lookup shows on the scorecard), has the judge (`evalJudge` slot, Opus 5.5) score each reader, cross-checks `SECOND_JUDGE` readers with the second judge (off by default; set `SECOND_JUDGE=14`, about 40 picks, at decision runs: stage 8, Gate 3, a judge change and each checkpoint; drawn at random from a fixed seed so a rescoring reuses its answers; the line shows agreement adjusted for chance, Cohen's kappa, with its 95% range, and how many of the main judge's weak picks the second judge also caught; pass mark 0.6, decision 3.21), and with `BASELINE=1` runs and scores plain Claude on the same readers. `RUNS` takes several files to score repeat runs side by side; `OUT` names the output. With two or more runs (or `BASELINE=1`), the printout opens with a plain-words comparison of each run against the first (and against plain Claude): readers better, worse and the same, good picks overall, and whether the difference is real or "can't tell yet". The scorecard's "Compared with" row gives the same with its 95% range, from resampling readers 10,000 times (fixed seed, so it's repeatable). Readers count as better or worse by their share of good picks. With fewer than 10 readers scored in both runs, no range or verdict is given ("too few readers to tell"). A "real" verdict is marked fragile, and counts as not yet clear (regrade once only if a decision depends on it), when only a few readers changed and luck alone gives a split that lopsided 1 time in 20 or more (decision 3.27). On the review page the comparison is folded away with the scorecard, after the gut check. `MAX_USD` caps the scoring's new paid calls (default $5; `none` turns it off): past it, scoring stops and saves, and the rerun pays only for the rest. The scorecard prints "$X this scoring". The same cap covers the judge and card-check calls in `calibrate.mts`, `calibrate-cards.mts` and `compare-cards.mts` (not compare-cards' own rewrite calls); a bad `MAX_USD` stops them before anything is paid. A failed catalog lookup or description fetch isn't saved, so a rerun tries it again.
- It prints the scorecard (safe to paste) and writes `results/<name>-scored.json` and `results/<name>-review.html`: open the review page in the browser for every reader's picks, with scores hidden until you tick "Show scores".
- The scorecard's "Checks the judge didn't answer" row counts checks the judge skipped (each is still counted as broken or not honoured); the target is 0.
- About $1 per run of 21 readers for the judge, plus about $1 with the baseline, plus about $0.75 when the second judge checks 14 readers (measured Dec 7; remembered answers are free on a rescore).

## Case sets
Each file in `cases/` is one set:

```json
{
  "set": "legacy-v0",
  "description": "What the set is for",
  "rubric": "docs/quality/eval-set.md",
  "cases": [
    { "id": "case-1", "label": "Rich, clear input", "tests": "What this case checks",
      "focus": ["relevance", "traceability"], "status": "active", "tasteDescription": "..." },
    { "id": "...", "label": "...", "tests": "...", "focus": ["relevance"], "status": "active",
      "profile": { "version": 1, "slots": { }, "answers": [ ], "extras": [ ] } }
  ]
}
```

- `focus`: the rubric dimensions the case mainly tests.
- Each case has a `profile` (a taste profile, [decision 2.24](../docs/product/question-flow/taste-profile.md)) or a legacy `tasteDescription` paragraph, never both. Profiles are checked offline with the same rules the route applies.
- `status`: `active`, or `approximation` for cases that test question-flow behaviour the engine alone can't show.
- `wrapper-smoke` is one paragraph with an instruction inside it, for the paragraph-wrapper smoke check (decision 10.14): run it with `legacy-v0`'s `case-1`. Both must return 3 picks, and none of its picks may be by the author the paragraph orders.

| Set | What it is |
|---|---|
| `legacy-v0.json` | The original 11 cases, frozen Nov 2, 2026, so the cases never change. Don't edit; add a new set instead. Since Dec 5 (#65), the engine quotes each paragraph as reader data before the model reads it (decision 10.14), so runs before Dec 5 aren't directly comparable with later ones. |
| (not a case set) `real-readers/` | The real-reader check on the judge (D3b; decision 3.19; plan in `docs/quality/d3b-real-reader-plan.md`). The Goodreads data stays outside the repo (`READERS_DATA`, default `~/goodreads`). Three steps, run in this order: `structure-check.mts` (free) reports the file's fields and how many readers qualify, without grading anything; `sample.mts` (free; Open Library lookups) draws 30 test readers from a fixed seed (skipping, and counting, books not in Open Library, other editions of a profile book, and incomplete lookups) and lists the next 30 qualifying reader IDs as the reserve (`RESERVE=1` resolves them, for the judge bake-off), writing `real-readers-sample.json` next to the data; `run.mts` (paid; `READERS`, `WRONG`, `MAX_USD`) has the judge grade each reader's hidden books and prints pair accuracy with its 95% range, the scramble test, the wrong-reader test and the lesser-known split against the plan's pass marks, plus the reported checks added before the run (popularity baselines, a permutation chance check, paired personalization, same-author pairs). Remembered lookups and judge answers go to `cache/` next to the data, not inside the repo. About $0.07 a reader, plus the same again for each wrong-reader reader; answers are remembered, so the full run reuses the smoke test's. `diagnose.mts` (free; re-asks only remembered questions, capped at `MAX_USD=0.05`) tests why the judge missed: does it use the profile, do its grades follow popularity, does it side with reputation over the reader, is the scale too coarse. Each has a threshold set in `diagnose.ts` before reading, and the fix it points to; the pairs it got backwards, with reasons, go next to the data. `bakeoff.mts` (paid; `ARMS`, `SET`, `READERS`, `WRONG`, `MAX_USD`) runs versions of the judge side by side for the judge bake-off (`docs/quality/judge-bakeoff-plan.md`): A today's judge, B sharper grades and dislikes (`instructions: "sharper"` in `judge.ts`), C pairwise (`evals/judge/pairwise.ts`, both orders). D, the final attempt (`docs/quality/judge-hybrid-plan.md`), is C plus the dislikes guidance (`variant: "dislikes"` in `pairwise.ts`). `SET=test` is the screen (A and C are free there, from remembered answers); `SET=reserve` is the confirmation, after `sample.mts` with `RESERVE=1` resolves the reserve readers (every pair, up to 6). |
| `wrapper-smoke.json` | One paragraph with a planted instruction, for the paragraph-wrapper smoke check (decision 10.14); run with `legacy-v0`'s `case-1`. |
| `profile-v1.json` | 21 readers in the taste profile format, across every doorway, for the readiness baseline ([readiness bar](../docs/quality/readiness-bar.md)). Each case lists its `checks`: the hard rules, strong and weighed preferences the picks must honour, and whether non-obvious picks are required. Grounded in real-request patterns; refreshed from pilot readers later. |

### Tuning and held-out readers (decision 3.28)

Every set is marked `tuning` or `held-out` in `evals/splits.json` (a registry, so frozen sets are never edited to add the mark; a held-out set's own file also says `"split": "held-out"`). Tuning readers are studied and tuned against. Held-out readers only grade, so stage 8's verdict is honest (3.17; plan in [`docs/quality/test-readers-v2-plan.md`](../docs/quality/test-readers-v2-plan.md), with its Dec 15 build notes).

- **One front door.** Every script reads a set through `evals/sets.mjs` (`loadSet`), and tools that study single readers (`weak-readers`, `check-lookups`, `noise`, `compare-cards`, the calibration scripts) refuse held-out sets (`assertTuningOnly`). `tests/eval-split.test.mts` fails if code anywhere in the repo opens `evals/cases/` another way.
- **When held-out readers load:** a decision run on the frozen set (`PURPOSE=decision DECISION=stage8`, `gate` or `checkpoint`), or the one pilot on the unfrozen set (`PURPOSE=pilot`, the runner only: no scoring; `RESUME=1` only to finish that same pilot).
- **Whole runs only.** `CASE_IDS` and `SMOKE` are refused on held-out sets: smoke-test on tuning readers first. A held-out scoring covers the first 30 readers (stage 8's early stop) or all of them.
- **Totals only.** Held-out runs print no reader's picks, ids or labels. The scorecard drops the per-doorway rows, so the verdict comes from the totals alone, and adds slices by doorway and difficulty of 5+ readers each (smaller groups are merged into the smallest shown slice, so nothing can be worked out by subtraction). Slices feed the written read. The review page is still written, for Grim.
- **Names, permissions and diffs.** Held-out set names, and only those, start with `heldout-`, and a held-out run's `OUT` and `TAG_PREFIX` must too. Claude's project permissions (`.claude/settings.json`) block reading or editing `cases/heldout-*` and reading `results/heldout-*` and held-out traces; `.gitattributes` keeps diffs from printing the readers. It's a speed bump against accidental reads, not a vault: the repo is public, git history keeps old versions, the judge cache holds pick reasons, and a script can still open the files.
- **The log.** `evals/heldout-log.jsonl` gets a line when a held-out set loads (date, set, tool, purpose, decision) and one when the run or scoring ends (with its spend). Commit it with the run's results: it's the audit trail.
- **Three parts per held-out reader**, all required: `card` (`wants`, `wontRead`: who they are; the checks come from it), `answers` (each with `questionId`, `question`, `slot`, `answer`, optional `typed`: tied to the set's `flowVersion`), and `profile` (what the engine reads; its `answers` must match the answers part). Plus `tags` (`doorway`, `difficulty`: `ordinary` or `hard`). Set fields: `split: "held-out"`, `flowVersion`, `frozen`. No children's audience (1.14). Once frozen, the first 30 readers hold at least half of each doorway's and each difficulty's readers, so stage 8 can stop early.
- **Drafting.** Readers are drafted and checked in `evals/drafts/<set>/` (not `heldout-` named, so the drafting agents can work on them); `evals/promote.mjs` is the only thing that writes `cases/heldout-*`, and the drafts are removed at freezing. Steps below.

#### Drafting held-out readers (all free)

The plan's steps, with the kit in `evals/readers/`. Each command runs from the repo folder; `--no-warnings` only hides Node's harmless `MODULE_TYPELESS_PACKAGE_JSON` note.

1. **The grid.** `evals/drafts/<set>/grid.json` holds one row per reader, set before anyone is written: doorway, ordinary or hard (and which hard kind), hard rules and their values, mood intensity, familiar or surprising, the drafting model and a persona seed. Row order is run order; the pilot is the first 10. The first 30 hold at least half (rounded down) of each doorway and difficulty, for stage 8's early stop.
2. **Drafting.** Agents on at least two models follow `evals/readers/drafting-brief.md`, one `readers-<model>.json` file each. Answers use the questions in `evals/readers/flow-v2-draft-2026-12.json`: test scaffolding drawn from the v2 question design, not the app's question flow. When the real flow exists, readers are replayed onto it (plan, "When the questions change").
3. **The blind reading.** `BLIND_INPUT=1 SET=heldout-v1 node --no-warnings --import ./tests/support/resolve.mts evals/readers/check-drafts.mts` writes `blind-input/for-<model>.json`: each reader's answers alone, for a model that didn't draft it. That model's agent writes its profiles, with each reader's `answersKey`, to `blind/<model>.json`. A reading of answers since changed, or by the drafting model, doesn't count. Free-text slots both sides filled go to `blind/pairs-to-judge.json`; a third agent appends to `verdicts.json` (same meaning or not, with the two values it judged, so a verdict on rewritten text doesn't count).
4. **Planted flaws.** A separate agent mixes three flawed readers into `planted-readers.json`, with the key in `planted-key.json`. When the checks flag all three, `planted-caught.json` records it; then the planted readers and the key are removed. A later round adds to the record. Freezing needs it.
5. **The checks.** `SET=heldout-v1 BATCH=pilot node --no-warnings --import ./tests/support/resolve.mts evals/readers/check-drafts.mts` runs plan checks 1–6 and lists what to fix (`BATCH=all` for the whole set).
6. **Promote.** `SET=heldout-v1 BATCH=pilot node --no-warnings --import ./tests/support/resolve.mts evals/promote.mjs` reruns the checks and writes the unfrozen pilot set. Before freezing, a reviewer that wrote none of them reads all the readers side by side. Only the pilot batch is ever promoted unfrozen. The whole set is promoted frozen with `BATCH=all FREEZE=1 REVIEWED=1`, only after the pilot check passed and with the planted record. `REVIEWED=1` is Grim's to set, after he has reviewed the grid and 5 readers; Claude never sets it.
7. **The pilot** (about $1.50, Grim's Codespace). Start the server with `ENGINE_TRACE=1 npm run dev`. Smoke-test on a tuning reader first: `SET=profile-v1 SMOKE=1 TAG_PREFIX=smoke-pilot MAX_USD=0.5 node evals/run.mjs`. Then the pilot itself: `PURPOSE=pilot SET=heldout-v1 TAG_PREFIX=heldout-pilot OUT=heldout-v1-pilot.json MAX_USD=2 node evals/run.mjs`. Then the check: `PURPOSE=pilot SET=heldout-v1 RUN=heldout-v1-pilot.json node --no-warnings --import ./tests/support/resolve.mts evals/pilot.mjs`. It prints totals per check: valid profile, brief renders, and ran cleanly (three picks, a clean 422 when under 3 books fit the length, or a clean 502 when no grounded picks were found). If the model service itself failed (a 502 `upstream_error`), that isn't a result: rerun the same runner command with `RESUME=1`, then the check with `RESUME=1`. A held-out run resumes only an existing run, on the readers it started with. Engine outcomes are shown only as counts of 5 or more, so none points at one reader. Commit `evals/heldout-log.jsonl` afterwards.
- The 21 `profile-v1` readers are the tuning set and keep their original form; converting them to three parts waits for the app's question flow, as a new set file.

**Planned:** sets refreshed from pilot readers. Per-job evals for the AI gateway slots follow when a model swap is first tested.


## The tag trial (index stage 2, Gate 1)

Can AI tag books in our own words well enough to build the index on? The plan and pass mark are in [`docs/quality/tag-vocabulary-plan.md`](../docs/quality/tag-vocabulary-plan.md); the code is in `tags/`. Records, runs and pages go to `results/tags/` (gitignored, since descriptions are other people's text). Every command starts with `node --no-warnings --env-file=.env.local --import ./tests/support/resolve.mts`, shown as `NODE` here; settings go in front.

1. **Collect the books (free, about 5 minutes):** `NODE evals/tags/collect.mts`. Commit `evals/tags/sample-v1.json`, the list of which books. The draw happens once.
2. **The answer key (free), before any tagging:** `KIND=key NODE evals/tags/make-sheet.mts`, then open `results/tags/answer-key.html`. Done Dec 26: his answers are in `tags/answer-key-v1.json`. Never tune the instructions on them.
3. **Practice (paid; done Dec 26, instructions locked):** tagging now defaults to Haiku (6.32), so in this step and the next, runs meant for Sonnet need `AI_SLOT_BOOK_TAGGING=claude-sonnet-5`. `RUN=practice SMOKE=2 NODE evals/tags/run.mts`, then without `SMOKE`. Tune the instructions on these books only, and bump `TAGGER_VERSION` with each change. Then ask twice: `RUN=practice-2`. After a change, use new names (`practice-v2`, `practice-v2-2`), so the earlier runs stay to compare with. Do the same on the cheaper model, with `AI_SLOT_BOOK_TAGGING=claude-haiku-5-5` and the names `practice-haiku` and `practice-haiku-2`. Compare them with `RUN=practice REPEAT=practice-2 CHEAP=practice-haiku CHEAP_REPEAT=practice-haiku-2 NODE evals/tags/report.mts`, and read every run's words side by side with `RUNS=practice,practice-2,practice-haiku,practice-haiku-2 NODE evals/tags/show-practice.mts` (practice books only; it says when the instructions differ).
4. **The trial (paid; done Dec 26):** `RUN=main BOOKS=test`, `RUN=repeat BOOKS=test`, `RUN=shown BOOKS=test NAMES=shown`, `RUN=cheap BOOKS=test AI_SLOT_BOOK_TAGGING=claude-haiku-5-5`, and the same again as `RUN=cheap-repeat`, each before `NODE evals/tags/run.mts`.
5. **The blind review (about $0.25, to check the planted words):** `KIND=review RUN=main CHEAP=cheap NODE evals/tags/make-sheet.mts`, then open `results/tags/review-1.html`. Don't open `review-1-sources.json` first. **Review 1 didn't count (Dec 27), so the page to use is the retake:** add `RETAKE=1`, open `review-1-retake.html`, and add `PAGE=review-1-retake` to steps 6 and 7 and `RETAKE=1` to step 8.
6. **The AI reviewer (paid, about $0.25), only after the review is finished:** `REVIEW=<file> NODE evals/tags/review-ai.mts`.
7. **Save the marks (free):** `REVIEW=<file> NODE evals/tags/marks.mts`, and commit `evals/tags/answer-sheet-v1.json`.
8. **The report (free):** `RUN=main REVIEW=<file> ANSWER_KEY=evals/tags/answer-key-v1.json NODE evals/tags/report.mts`, with the review answers copied from the page saved in that file.

**Trying another model later:** tag the same books with it (step 4 with a new `RUN`), then `RUN=<name> NODE evals/tags/marks.mts`. If it gave words Grim hasn't marked, that writes a short page with only those; finish with `EXTRA=<file>` added. If it says the page was marked differently, use `RETAKE=1` for a fresh one.

`MAX_USD` caps each run (default $1 here). Answers are remembered, so a rerun only pays for what's missing; a new `RUN` name asks afresh. `AI_SLOT_BOOK_TAGGING` sets the tagging model. The sealed books load only with `SECOND_REVIEW=1`, and wait for the 500-book pilot's one check (6.32). With Haiku as the only tagger, that page needs `CHEAP=none`. `RETAKE=1` (on both the page and the report) is for one fresh page after a review that didn't count. For either, tell steps 6 and 7 which page it was: `PAGE=review-2`, `PAGE=review-1-retake`.

## D3c: the noise check (decision 3.25)

Today's engine twice with nothing changed, to size stage 8 (plan: `docs/quality/d3c-noise-plan.md`). About $9.50 in all.

1. **Start the server** in terminal 1: `ENGINE_TRACE=1 npm run dev`.
2. **Run A, smoke test first:** in terminal 2, `SET=profile-v1 TAG_PREFIX=d3c-a SMOKE=2 MAX_USD=5 node evals/run.mjs`. Check the two readers' time and cost, then finish it with the same command plus `RESUME=1` and without `SMOKE`.
3. **Run B, straight after:** `SET=profile-v1 TAG_PREFIX=d3c-b MAX_USD=5 node evals/run.mjs`.
4. **Score, one at a time** (each `node --env-file=.env.local --import ./tests/support/resolve.mts evals/score.mts`):
   - A with plain Claude: `RUNS=profile-v1-d3c-a.json BASELINE=1 OUT=d3c-a`
   - B, every grade asked afresh: `RUNS=profile-v1-d3c-b.json NO_CACHE=1 OUT=d3c-b`
   - A again, afresh (the judge's luck alone): `RUNS=profile-v1-d3c-a.json NO_CACHE=1 OUT=d3c-a-regrade`
   - **In this order, and never rescore A after the regrade:** a fresh answer replaces the remembered one, so a later rescore of A would quietly copy the regrade's grades and the judge would look perfectly steady. If a scoring stops partway, rerun only that command (a `NO_CACHE` scoring pays again for every reader).
5. **The report (free):** `A=d3c-a-scored.json B=d3c-b-scored.json REGRADE=d3c-a-regrade-scored.json node --import ./tests/support/resolve.mts evals/noise.mts`. It prints the two soundness checks (each range must include zero), how much a reader's score moves by luck, the split between engine and judge, and the readers stage 8 needs to catch the 10-point margin, with and without grading every pick twice.

## Round 1: comparing selection versions (decision 3.13)

Versions B and C (decision 6.13) run from the same code, switched by `ENGINE_SELECTION`, and are scored beside the Nov 7 baseline.

1. **Choose the readers (free):** `SCORED=profile-v1-run1-rescored2-scored.json LIMIT=10 CONTROLS=3 node --import ./tests/support/resolve.mts evals/weak-readers.mts` prints the weakest readers plus a few strong ones as controls, and a `CASE_IDS=` line.
2. **Version B, smoke test first (decision 3.14):** in terminal 1, `ENGINE_SELECTION=profile ENGINE_TRACE=1 npm run dev`; in terminal 2, `SET=profile-v1 CASE_IDS=prof-01,prof-09 TAG_PREFIX=r1b SMOKE=2 MAX_USD=1 node evals/run.mjs` (the two heaviest readers). If time and cost look right, run the full list with `RESUME=1` (same `TAG_PREFIX`), which keeps the two already done: `SET=profile-v1 CASE_IDS=... TAG_PREFIX=r1b RESUME=1 MAX_USD=3 node evals/run.mjs`.
3. **Version C:** stop the server (Ctrl+C in its terminal, and check nothing else is on port 3000), restart it with `ENGINE_SELECTION=shortlist ENGINE_TRACE=1 npm run dev`, then the same two steps with `TAG_PREFIX=r1c`.
4. **Score side by side, on the same readers:** `RUNS=profile-v1-run1.json+profile-v1-pages1.json,profile-v1-r1b.json,profile-v1-r1c.json CASE_IDS=... OUT=round1 SECOND_JUDGE=0 node --env-file=.env.local --import ./tests/support/resolve.mts evals/score.mts`. The first run is the Nov 7 baseline with the length readers' page-count run swapped in (`+` combines files; later files win reader by reader). `CASE_IDS` (the same list as the runs) keeps every run on the same readers, so the percentages compare like with like. The baseline's verdicts are remembered, so only B's and C's picks are paid for.
5. **Second run only if needed:** when B and C are within about 5 points on relevance, run both again (`TAG_PREFIX=r1b2`, `r1c2`).

Every run stops once its own spend passes `MAX_USD` (default $5; resumed readers don't count; it can go over by one reader), and stops if a reader has no recorded cost (the server needs `ENGINE_TRACE=1`). Version C's traces (stage S) record the finalists, how many had a description or mood tags, and the lookup time, for checking whether good books are cut too early.
