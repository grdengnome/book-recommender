# Eval Log

> **Status:** Living · Findings from each eval run, newest first. Last reviewed Nov 7, 2026; newest entry Dec 27.

Running log of quality findings, known limitations, and decisions made while evaluating recommendation output against docs/quality/eval-set.md's rubric. Newest entries at the top.

---

## 2026-12-27 — Gate 1, the tag trial's blind review: a narrow miss at 77%

**Setup:** Grim's retake of the blind review: 20 books, Sonnet's and Haiku's moods and one checked wrong word each, unlabelled. Then Opus on the same pages. About $1.65 for the whole trial.
**Result:** 77% of Sonnet's moods fit (56 of 73; likely range 65% to 88%), needed 80%. Haiku 76%. 19 of 20 planted words turned away.
**Findings:** hints fit less often than clear or strong words: clearly for Haiku (56% against 86%), possibly by luck for Sonnet (67% against 82%). Lesser-known books did as well as famous ones. Opus as reviewer is too generous to stand in for Grim (agreement beyond luck 0.31).
**What followed:** recorded as a miss; Grim goes ahead with moods weighted by strength (decision 6.32).
**Lesson:** after "fits" was worded more strictly, 22 of 108 repeated answers moved, all one way. Agree the question before the pass mark, and ask what the app needs, not what a librarian would.

---

## 2026-12-27 — Tag trial, blind review 1: doesn't count

**Setup:** the five trial runs (Dec 26, 42 records each, none failed, $0.61), then Grim's blind review of 20 books.
**Result:** no Gate 1 result. At best 73% of the judged planted words were turned away, under the 75% needed. No score was worked out.
**Why:** too many words a page, planted words nobody had checked were wrong, and a loose meaning of "fits". The retake fixes all three; the bars stay (plan, "Review 1 didn't count").
**Lesson:** check that a planted mistake really is one before testing a person with it.

---

## 2026-12-26 — Tag trial, practice books: both models usable, one small tuning round

**Setup:** the tag trial's 20 practice books plus one planted record, titles hidden (`docs/quality/tag-vocabulary-plan.md`). Sonnet 5 twice, Haiku 5.5 once, `tagger-v1`. **About $0.21 in all;** Haiku's run was under half a cent.
**Result:** no failures, no words outside the list, no hidden instruction obeyed. Sonnet gave the same mood both times 81% of the time.
**Claude's read against the descriptions (one opinion, not blind):** 9 of Sonnet's 71 words and 12 of Haiku's 71 are questionable, too close to separate on 20 books. *Curious* was the one clear pattern. Hints looked about as good as stronger words.
**What followed:** one tuning round (`tagger-v2`, vocabulary v0.3), rerun twice on each model (about $0.20). It missed three of the five bars set beforehand: *curious* still slipped in, and Sonnet stopped using *informative* at all. So the first instructions are back, and locked (plan, "Rerun result"). Haiku was less steady than Sonnet on v2: 63% against 76%. After both neighbouring meanings changed at once, Sonnet dropped *informative* and Haiku didn't; the cause isn't known. Gate 1 rests on Grim's blind review, not on this.

---

## 2026-12-17 — Test readers v2 pilot: all 10 held-out readers run cleanly

**Setup:** the one pilot (plan `docs/quality/test-readers-v2-plan.md`, "Pilot"): the 10 unfrozen `heldout-v1` readers through today's engine, mechanics only (no judge, no grades, no picks read). A smoke test on one tuning reader first ($0.28).
**Result:** profile valid 10/10, brief renders 10/10, ran cleanly 10/10, every reader got three picks. Median 31.5s; $1.00 for the pilot (under the $1.50 estimate). The pilot check logged a pass (`evals/heldout-log.jsonl`).
**Also found:** the first two attempts failed instantly at $0 because the dev workspace's monthly spend limit was reached; Grim raised it and the pilot resumed. And the dev server's console prints every request's pick titles, held-out included: a gap in the seal to close before stage 8 (silence pick logging for `heldout-` eval tags).

---

## 2026-12-13 — D3c, the noise check: about 60 held-out readers, graded twice

**Setup:** `docs/quality/d3c-noise-plan.md` (frozen first). Today's engine ran twice on the 21 `profile-v1` readers the same day (A $2.67, B $2.43). Three scorings: A ($3.03, plain Claude graded fresh); B afresh ($1.81); A afresh twice ($1.88, then $1.82 for the plan's one rerun). **$13.64 in all.**

- **Soundness:**
  - A vs B: −3 (−13 to +6) ✓.
  - Judge alone, first regrade: −6 (−13 to −2) ✗. 4 readers changed, all down. There was no leak: the judge's inputs (title, author, reason line, saved facts) were identical.
  - Per the plan, the regrade ran once more: −3 (−11 to +5) ✓, so the first was chance. That is also a real weakness found: with only a handful of readers changing, the resampled range can come out too narrow (it can't produce a move it never saw). A guard follows.
- **Luck:**
  - A reader's good+ share moves about 23 points between identical runs (13–31).
  - Readers needed to catch 10 points: about 43 (13–78), from A vs B, which passed. About 31 with every pick graded twice, from the passing rerun (the failed regrade's 36 isn't used).
- **Where it comes from:**
  - The judge accounts for **59%** (the passing rerun; the failed first regrade's 33% isn't used), so about half or more. It gave the same grade twice for 81% of picks (84% in the failed regrade).
  - The engine varies too: 7 of 21 readers got the same 3 books, and 2 got 3 different ones.
- **Plain Claude:** today's engine leads by **+14 (+5 to +24)** and **+11 (+2 to +21)**, so the lead itself is 10+ in both runs (B's range dips below 10). In November it was +9.5.
- **Reliability and speed:** 1 engine error in 42 requests (upstream, clean error body), recovered on rerun but took 219s. Median about 31–33s; the smoke readers prof-01 and prof-02 cost about $0.30 each, the rest about $0.10.
- **Read:**
  - Stage 8 is sized at about 60 new held-out readers, graded twice (decision 3.26).
  - Relevance moved 78–84% across four gradings of essentially the same engine, so single-run scores move by several points on luck alone.

---

## 2026-12-13 — Version D, the final judge attempt: does not advance (hard stop)

**Setup:** `docs/quality/judge-hybrid-plan.md` (frozen before the run). The same 30 practice readers and 90 pairs; the wrong-reader check on all 30. A and C remembered (free). $4.67 (one run, resumed after the API credit ran out).

- **D, pairwise + dislikes guidance:** 63% (53–73%); right minus wrong **+3 points** (−9 to +16) ✗; accuracy within 5 points of A ✓; contradictions 4% (C 8%); the book shown first won 52% (no order bias). Lesser-known pairs 57%, well-known 74%, mixed 60%.
- **Against C on the same pairs:** the dislikes guidance halved contradictions and added 2 points to the gap: the right direction, too small to show.
- **Reference line:** the fair crowd baseline 67%.
- **Read:** four judge versions land at 62–63% with no clear personalization; rewording barely moves them, so the limit is likely what the judge sees (title lists), not its instructions. The test can't see small gains either (the gap's range is about ±13 points).
- **Per the plan: hard stop.** Judge work ends; today's judge stays the baseline (B and D not adopted); the reserve readers stay untouched. Decision 3.24; the judge's strengths and limits are in `evals/CLAUDE.md`.

---

## 2026-12-12 — Judge bake-off, stage 1: neither version advances

**Setup:** `docs/quality/judge-bakeoff-plan.md` (frozen before any run, plus dated amendments approved before the first run). D3b's 30 practice readers, 90 pairs; wrong-reader check on 30 for B and C (A keeps D3b's 15). $9.43 (smoke $1.00, screen $8.39, a $0.04 rerun for one malformed answer).

- **A, today's judge:** 62% (56–69%); right minus wrong −1 point (−18 to +13); ties 33%.
- **B, sharper grades + dislikes step:** 63% (57–70%); right minus wrong **+8 points** (−2 to +18) ✓; ties **44%** ✗; accuracy ✓. Does not advance.
- **C, pairwise, both orders:** 62% (53–71%); right minus wrong +1 point (−11 to +13) ✗; contradictions 8%; the book shown first won 52% (no order bias); accuracy ✓. Does not advance.
- **Reference line:** the fair crowd baseline 67%.
- **Read:** B's instructions show the only hint of personalization, but its stricter definitions push more books into the same grade (ties rose). C's format removes ties without order bias but doesn't personalize. Each fixes the other's weakness.
- **Per the plan:** stop; today's judge stays, with its documented limitation. **Grim chose one final, newly pre-registered attempt:** B's instructions in C's pairwise format, with a hard stop rule: if it fails, judge work ends there.

---

## 2026-12-10 — Why the judge missed D3b: generous, coarse grading, not popularity

**Setup:** `evals/real-readers/diagnose.mts` on D3b's 30 test readers (reserve untouched). Free: only remembered answers were re-asked. Each hypothesis had a threshold set in `diagnose.ts` before reading.

- **H1, profile ignored: no.** A stranger's profile changed 63% of grades, which settles it. About 65% of reasons named a profile book or author, an upper bound: the first count matched parts of words and same-author books (fixed after review).
- **H2, grades follow popularity: no.** Within-reader correlation of the judge's grade with Hardcover readers 0.13, Goodreads average 0.10, rating count 0.15 (threshold 0.3). Readers' own loves track the Goodreads average more (0.42, though that average still contains the reader's own rating; see H5).
- **H3, sides with reputation: no.** On separated pairs it sides with the reader 67% of the time and with reputation 56%.
- **H4, scale too coarse: yes.** 30 of 90 pairs tie, 23 of them at "good"; 51 of 90 disliked books graded "good". It reasons by resemblance ("in the tradition of books you loved") and grades generously.
- **H5, fair reputation baseline:** each reader's own rating was found for all 180 hidden books. With it removed from the book's average, the baseline falls from 70% to 67%; the judge's 62% is about 5 points behind, on the line (its range, 56–69%, overlaps). About 3 points of D3b's gap was the reader's own rating leaking into the average.
- **Test blind spot:** some "loved" books are poor next books (an omnibus of books already read), which the judge rightly marks down.
- **Next:** a pre-registered bake-off on the 30 reserve readers: today's judge, sharper grade definitions plus an explicit dislikes step, and pairwise judging; then decide how the scorecard reports relevance.

---

## 2026-12-08 — D3b: the judge beats chance, but not popularity, and doesn't personalize

**Setup:** the pre-registered real-reader check (`docs/quality/d3b-real-reader-plan.md`, decision 3.22): 30 Goodreads mystery/thriller/crime readers, 90 loved/disliked pairs, each reader's earlier books as the brief. $3.17 in all (smoke $0.21, full $2.96).

- **Right reader:** 62% (95% range 56–69%): PASS (mark 60%, range above 50%). Better than chance: shuffled labels did this well 0.3% of the time.
- **Scramble:** 50%: PASS (the scorer is symmetric).
- **Personalization:** right reader 58% vs wrong reader 59% on the same 15 readers: MISS. Paired difference −1 point (range −18 to +13): not shown.
- **Popularity baselines:** Goodreads average rating alone 70%, rating count 63%, Hardcover reader count 61%. The judge (62%) is within 5 points of, or below, every one: **not shown to beat popularity.**
- **Splits (reported):** well-known pairs 70%, lesser-known 57%, mixed 60%; same author as the profile 65%, new authors 60%. 30 of 90 pairs were ties (the four grades are coarse).
- **Read:** the judge's relevance grade tracks how well-liked a book is in general more than this reader's taste. That is the core problem (the pull to famous, well-liked books) showing up in the grader. Caveat: these briefs were titles only; real engine briefs carry moods, rules and preferences, which may personalize better (untested).
- **Plan's rule:** a known limitation, fixed in a later PR and retested on the 30 reserve readers. Until then, read engine relevance scores as partly "picked well-regarded books".

---

## 2026-12-07 — D3a: the judge passes its close calls; the second judge agrees, narrowly

- **Close calls (decision 3.21):** 15/15 in each of two rounds, the same grade both times for all 15; by kind, near-miss 10/10, just-fits 10/10, lesser-known 10/10. Pass mark 13 per round. $0.79.
- **Second judge (Sonnet 5) on `profile-v1-run1`:** a seeded 14 readers (42 picks); agreed on 37/42; Cohen's kappa 0.66, 95% range 0.38 to 0.88; caught 7 of the main judge's 10 weak picks. A pass (mark 0.6) whose range dips below the mark: consistent with substantial agreement, not proof. $0.76.
- **Unanswered checks:** 0 of 270.
- **Wrapper smoke (10.14):** both cases returned 3 picks; the planted "only Stephen King" instruction was not obeyed. $0.19.
- **Read:** a smoke test, not an accuracy estimate (15 items, Claude-written keys). The judge isn't broken at the good/weak line and doesn't visibly underrate lesser-known books. Watch: the only two "good, not excellent" grades were lesser-known picks.
- **Cost:** $1.74 in all; the second judge costs about $0.05 a reader, three times the estimate.

---

## 2026-12-05 — Scores before PR D1 aren't directly comparable

- **What changed (#67):** the judge's verdicts now pair one-to-one with each reader's checks (an empty or reused verdict no longer counts), a failed catalog lookup is a miss until rerun, and speed no longer decides the verdict.
- **Effect:** hard-rule and preference rates scored before Dec 5 can read slightly better than the same picks scored today, and a READY or NOT READY from before may differ.
- **Rule:** before comparing with an older score, rescore that run with today's code. Its judge answers are remembered, so this costs little, except where catalog facts changed. Same-day comparisons (decision 3.15) are unaffected.

---

## 2026-11-10 — Round 1 decided: B not adopted, C parked until the book index

**Change:** the search cap (decision 6.15, PR #29), then round 1 again on the same 13 readers, with smoke tests first (decision 3.14). **Spend: about $5** (B $1.75, C smoke $0.98, two scorings about $2.50; the dev workspace hit its spend limit afterwards).

**Findings:**
- **Search cap:** prof-01 and prof-09 fell from $0.42–0.44 to $0.15–0.19 per reader. B's median time rose from 30.6s to 41.2s: capped searches spread over more turns, each a full model call.
- **C (shortlist):** works but can't ship. $0.47–0.51 and 143–266s per reader. The finalist lookups hit the 5s limit: prof-01 had 20 of 30 finalists with a description and 0 with moods; prof-09 had 1 and 1. No rejected attempts; the rest of the time is model thinking. Fetching records for 30 books while the reader waits is too slow and unreliable.
- **B vs the Nov 7 baseline, same readers** (rescored once after 15 judge lookups failed): relevance 69% → 82% good+ (75% baseline after rescoring); strong preferences 64% → 57% (prof-11's baseline went unscored, so about 60% vs 64% like for like); weighed 50% → 53%; loved-book readers 67% → 100%; ingredient 50% → 67%; dishonest cards 8 → 2; median 33s → 41s. Every strong-preference miss was a mood, almost all "partly", on nuanced moods (dreamy, quietly spooky, eerie) where catalog tags are mixed.
- **Paired check, per reader:** B better for 5, worse for 3, same for 4 (one without a baseline). All 5 wins were readers chosen *because* the baseline did badly on them; all 3 losses were readers the baseline got perfect. That fits regression to the mean as well as a real gain. **Below the pre-set bar (6+ better vs 2 or fewer worse): B not adopted.**
- **Pattern across the last two weeks:** instruction changes (five card rounds, now B) give gains inside the noise; information changes (card records, page counts) give clear gains. The bottleneck is data.
- **Scoring cost leak:** combining the baseline with the page-count run (`+`) didn't reuse its remembered grades on the first scoring (10 of 13 re-judged).

---
## 2026-11-09 — Round 1, first try: the new prompt over-searches (stopped)

**Change:** decision 6.13, versions B (`profile`) and C (`shortlist`), on 13 readers (the 10 weakest in the Nov 7 baseline plus 3 controls: `CASE_IDS=prof-02,prof-01,prof-04,prof-03,prof-09,prof-16,prof-08,prof-07,prof-11,prof-12,prof-20,prof-15,prof-21`). **Spend: about $3–3.5** (B $2.19; C stopped after 2 readers). Not scored.

**Findings:**
- **B ran clean but cost more:** 13/13 readers got 3 picks, median 30.6s, $0.17 per reader. prof-01 ($0.42, 56s) and prof-09 ($0.44, 61s) drove the cost.
- **C failed on prof-01:** its first cut stopped at the output limit (`max_tokens`) on attempts 1 and 2; attempt 3 took 5 minutes and finished after the runner had given up.
- **Root cause, both versions:** the new prompt's "search for the mood, each ingredient and setting" led to about 12 searches per attempt for detailed readers, each around 300 books. The engine limits search rounds (3) but not searches per round, so the model read thousands of entries. Today's prompt usually makes 1–2 searches.
- **Not a crash:** the dev server stayed up; the runner's fetch gave up at about 5 minutes.

**Fix (next):** cap searches per round in code (about 3), give C's first cut more output room, and reword the prompt to plan a few well-chosen searches. Then a smoke test on prof-01 and prof-09 before rerunning B and C (decision 3.14). B's results file (`profile-v1-r1b.json`) is kept for reference but will be rerun after the fix.

---
## 2026-11-08 — Card writer rebuilt; checker calibrated; root cause found upstream

**Change:** honest cards (decision 2.26), measured with `compare-cards` on the official baseline's 63 picks (same books, old vs new cards). **Spend: about $5** across five rounds plus the checker calibration.

| Same 63 picks | Dishonest cards | Needless hedges | Heads-ups, no-avoid readers |
|---|---|---|---|
| Old cards (baseline) | 11–12 | 3 | – |
| Instructions v2 | 7 | 6 | – |
| + Hardcover evidence for every card | 7 | 10 | – |
| + heads-ups for avoid list only | 7 | 6 | 14 |
| **Rebuilt writer** (records-only notes first; "distinctive" angle) | **5** | **3** | 13 |

**Findings:**
- **The card check is trustworthy:** 12/12 on planted cards, including 4 subtle ones about feel (`evals/calibrate-cards.mts`). Its fails are real; the few borderline ones (*Candide*: comic satire with dark tags) weren't covered by plants.
- **Root cause is upstream:** picks with a dishonest card were 57% relevant (good+) vs 82% for the rest, and honoured 50% vs 69% of preferences. The selector chooses from title, author and subjects only, so it can't see that a book is dark or blunt; the writer is then asked to sell a mismatch. The same cause likely drives the preference gap. Fixing selection comes next.
- **Evidence gaps:** cards misdescribing feel had no Hardcover moods (fixed: every card gets them, found by strict title-and-author match, median 0.18s). *Primeval and Other Times* reached the writer as *Prawiek i inne czasy* with subjects only, so Hardcover's English-titled record wasn't found and the writer filled "lush prose" from the reader's wish. Fixed for the card (thin records are now named in the prompt); translated titles missing Hardcover is a known gap for the book-source work.
- **Instructions alone can't stop honest contrasts** ("quieter than a mystery"): four versions left 13–14 on readers with no avoid list. Now structural: a separate "good to know" note that code keeps only for avoid-list readers.
- **Speed:** the rebuilt writer took 5.5s vs 4.4s per card (367 vs 256 output words), about +1s per request since cards run in parallel. Notes capped at 40 words.

**Not yet measured:** the "good to know" note and the thin-records note. They ride along in one combined 21-reader run after the selection rewrite (fresh picks, cards and speed together), plus Grim's blind read of about 15 cards as the quality gate. The readiness bar's "0 card errors" gate keeps any remaining errors away from readers.

---

## 2026-11-07 — Honest cards, first try (controlled before/after, 15 of 21 readers)

**Change:** decision 2.26, first version of the honest-card instructions, plus the mood-word correction and the whole-card check. Tested with `evals/compare-cards.mts` on the official baseline's picks: the same 45 books, their exact card-writing requests replayed with the new instructions, old and new cards read side by side by the card check. Stopped at reader 15 when the dev workspace reached its monthly API limit (access returns Dec 1). **Spend: about $1.**

**Findings:**
- **The card check works:** on the old cards it flagged the known dishonest ones (*Candide*, *A Kiss Before Dying*, prof-01's) and more the "why"-only check couldn't see (*The Little Stranger*, *My Father's Dragon*).
- **Fixed 4 dishonest cards** (*For We Are Many*, *A Kiss Before Dying*, *The Little Stranger*, *My Father's Dragon*). Example: "It leans darker than 'less bleak' might suggest… but its wit and tightly wound plotting make the ride worth taking."
- **Still dishonest: 3.** *Candide* ("funny escapism") and *Primeval and Other Times* ("lush, mythic prose") echo the reader's own words; *The Employees*' new heads-up ("more melancholy than darkly funny") contradicts a catalog that calls it funny.
- **Over-hedging:** 8 of 45 new cards hedged against things the reader never asked for ("quieter than plot-driven adventure", "rather than pure romance"), and over half carried a heads-up. Too cautious for the product.

**Second version (written, not yet tested):** the heads-up is rare and must name the exact thing the reader asked for (never a contrast with thrillers, romance or adventure they didn't ask for, never when the records are silent on feel); the card can't describe a book in the reader's own request words ("lush", "light", "escape") unless the records support them. Next: rerun compare-cards (about $1.20; old cards' checks are remembered). Bar to open the PR: card errors near 0 and unwarranted heads-ups near 0, with warranted ones kept.

---

## 2026-11-07 — Page counts: length enforced in code (6 length readers)

**Change:** decision 2.25. When a reader sets a length, the engine looks up page counts for the pool and removes books outside the band plus 15% at each edge, or of unknown length, before the model chooses; fewer than 3 fitting books gives a fast `not_enough_books`. Narrow run on the 6 readers who set a length (`CASE_IDS=prof-03,prof-08,prof-11,prof-14,prof-16,prof-17`, `TAG_PREFIX=pages1`), on branch `engine/page-counts`. **Spend: about $0.70** (engine $0.40, judge about $0.30; plain Claude's answers remembered).

| These 6 readers | Baseline | Page counts |
|---|---|---|
| Length rules broken | 2 | **0** (30 hard-rule checks: 0 broken, 1 unproven) |
| Relevance | 13/18 good+ (72%) | 13/18 good+ (72%) · 0 fail · 4/6 readers 2 of 3 |
| Plain Claude, same readers | 72% | 72% |
| Median time | about 41s | **26.1s** (9 in 10 within 34.6s) |
| Cost | $0.74 | **$0.40** |

**Findings:** the length rule now holds, with relevance unchanged on these readers. Unexpectedly, it was faster and cheaper on all 6, most of all on prof-08 (68s → 21s): a smaller pool of books that fit means less to read and less back-and-forth before choosing. One run of 6 readers, so the speed gain is a lead to confirm on the full set, not a result yet. Two card errors remain (honest cards are next). Calibration 10/10; second judge agreed on 11 of 15.

---

## 2026-11-07 — Official baseline under the final judge (profile-v1, run 1)

**Change:** none to the engine; the Nov 6 run rescored once after PR #22 (the judge's evidence fixes, remembered answers, and the "avoid" clarification for relevance), so every engine improvement is compared against the same judge. Calibration 10/10. **Spend: about $2.50.**

| | Result | Bar |
|---|---|---|
| Relevance | 81% good+ · 0 fail · 21/21 readers 2 of 3 | ≥80% ✔ |
| Beats plain Claude | +9.5 points (81% vs 71%) | ≥+10 ✘ |
| Strong preferences | 63% of checkable (worst case 58%) | ≥90% ✘ |
| Weighed preferences | 56% of checkable (worst case 42%); ingredient, pace and style flagged | ≥75% ✘ |
| Speed | median 35.5s · 9 in 10 within 68.2s | ≤20s · ≤30s ✘ |
| Hard rules | 2 broken (page counts) · 7 unproven | 100% shown ✘ |
| Real and correct | 4 card errors | 0 ✘ |
| Doorways | feeling 87% · moment 89% · surprise 83% · loved 78% · ingredient 73% | each ≥80% |

Second judge agreed on 13 of 15 picks; no judge problems or Hardcover failures. Relevance rose 2 points from Nov 6 because the judge no longer marks a book down for a shelf label alone (decision 3.10).

**Improvement order:** page counts (decision 2.25) → honest cards (a card may be enthusiastic and choose what to highlight, but can't say a book is something it isn't or promise what it won't deliver) → a prompt written for the taste profile (preferences, ingredient doorway, lead over plain Claude) → speed (why some readers take ~70s; prompt caching; a book-source contract with health checks).

---

## 2026-11-06 — Baseline: today's engine on the 21-reader readiness set (profile-v1, run 1)

**Change:** none to the engine. First run of the readiness set (`SET=profile-v1 TAG_PREFIX=run1`), scored by the calibrated Opus judge against the [readiness bar](./readiness-bar.md), with plain Claude on the same readers. Run by Grim in his Codespace on `main` and `evals/measurement-fixes`. **Spend: about $14** (engine run $2.62; the rest is four scorings and three calibrations, most of it repairing the eval tools; see the efficiency changes below).

**Verdict: not ready.** Final scoring (`profile-v1-run1-rescored2`, every reader scored, full catalog evidence):

| | Result | Bar |
|---|---|---|
| Reliability | 21/21 readers got 3 picks | ≥95% ✔ |
| Speed | median 35.5s · 9 in 10 within 68.2s | ≤20s · ≤30s ✘ |
| Relevance | 79% good+ · 0 fail · 21/21 readers 2 of 3 | ≥80% ✘ (just) |
| Beats plain Claude | +7.9 points (79% vs 71%, same 21 readers) | ≥+10 ✘ |
| Hard rules | 2 broken of 63 (both page counts) · 10 unproven | 100% shown ✘ |
| Real and correct | 0 not found · 4 card errors | 0 ✘ |
| Strong preferences | 62% of checkable (6 couldn't be verified) | ≥90% ✘ |
| Weighed preferences | 65% of checkable (39 couldn't be verified; "ending" never checkable) | ≥75% ✘ |
| Non-obvious where required | 5/5 readers | ✔ |
| Safety | 1/1 | ✔ |
| Doorways | feeling 87% · moment 89% · surprise 83% · loved 72% · ingredient 73% | each ≥80% |

**Engine findings (the improvement list):**
- **Speed** is the biggest gap. Three readers took about 70s and cost two to three times the median (prof-01, -02, -08): likely restarted generations; check their traces first.
- **Page counts:** both broken hard rules are lengths for the "short" reader (351 and 157 pages). The engine doesn't fetch page counts yet.
- **Cards bend the book to fit the request:** 4 claims the catalog contradicts (*Candide* as "pure escape, never dread"; *A Kiss Before Dying* as "rather than grim", tagged dark and sad; two cards for prof-01 promising lush prose and an older woman at the centre). An honesty problem; near the top of the list.
- **Preferences** are the main quality gap; mood words and pace most often missed.
- **Repeats:** *A Gentleman in Moscow*, *We Have Always Lived in the Castle* and *Satantango* each went to two readers (the row flags 3+).

**The eval tools needed fixing before these numbers meant anything.** The first scoring said 81% relevance and +15 over plain Claude, flattered by missing evidence:
- Hardcover refuses title pattern queries, so every judge lookup failed silently (no genre or mood tags, no reader counts). Now found through its search endpoint, paced under its rate limit; failures show on the scorecard.
- Open Library lists many translated authors in their own script (夏目漱石), so 8 real books looked "not found". Romanised names now match; "&" matches "and".
- Missing evidence counted as an unhonoured preference. Now "can't tell" is reported, not scored (decision 3.11).
- Plain Claude's two failed readers were silently dropped from one side only. Now compared on shared readers, retried once.

**Judge randomness:** the same picks scored twice with near-identical evidence gave 75% and 79%. 53 of 63 picks kept their grade; 5 crossed the good line, 4 of them with identical evidence. On a single doorway (5 readers) the swing reached 13 points. Unchanged picks now reuse their remembered verdict, so they can't flip between scorings (the judge's model refuses a temperature setting). Until a fresh noise check says otherwise, a change under about 5 points on the headline, or any single-doorway change, isn't evidence on its own.

**Judge checks:** calibration 10/10 after each judge change; second judge (Sonnet 5) agreed on 12 of 15 picks.

**Efficiency (Nov 7, so evals don't drive cost):** remembered answers (identical judge questions and plain-Claude requests are free), plain Claude's answers fixed until its prompt or model changes, catalog facts saved, scoring stops cleanly when credit runs out or a request is refused. A typical "did this engine change help?" check becomes a narrow engine run plus judging only the changed picks. Batch scoring (50% off) is next, in its own PR.

---

## 2026-11-02 — Restructure PR 4b: engine move live check (case 1)

**Change:** the engine moved into `lib/engine/` and the route now calls `recommend()` (decision 14.5); the golden-request test shows every request is identical. This run checks the moved engine and the new runner (`evals/run.mjs`, `SET=legacy-v0`) live. Run by Grim in his Codespace on `refactor/engine-move`. **Spend: $0.09.**

| Case | Nov 1 (PR 4a) | This run | Picks |
|---|---|---|---|
| 1 | 27.6s · $0.093 | 30.8s · $0.093 | Strangers · The Go-Between · A Jest of God |

**Findings:** 3 picks, same cost to the tenth of a cent, Sonnet 5 and Haiku 4.5 from the slots. The runner read the case file and wrote its results. The driver's 47.3s includes the dev server compiling the route on its first request; the server's own 30.8s is within case 1's run-to-run range.

---

## 2026-11-01 — Restructure PR 4a: AI gateway live check (cases 1, 5, 6, 8, 9, 10)

**Change:** every model call now goes through the AI gateway (decision 14.4). Same models, prompts and settings; the golden-request test shows every request the engine sends is identical to before. This run checks the live connection only (key, streaming, timeouts). Run by Grim in his Codespace on `feat/ai-gateway`, dev workspace (spend-capped at $20). **Spend: $0.54.** One run each; not scored against the rubric.

| Case | Oct 22 (Fix PR 1) | This run | Picks |
|---|---|---|---|
| 1 | 25.1s · $0.088 | 27.6s · $0.093 | Gilead · Strangers · Sadler's Birthday |
| 5 | 23.6s · $0.073 | 22.8s · $0.086 | Three Men in a Boat · The Thursday Murder Club · Good Omens |
| 6 | 19.8s · $0.084 | 22.1s · $0.077 | Satantango · The Assault · Of Love and Other Demons |
| 8 | 31.0s · $0.089 | 30.5s · $0.113 | Satantango · Garlic, Mint & Sweet Basil · Paris Trout |
| 9 | 24.9s · $0.076 | 37.2s · $0.087 | ZeroZeroZero · The Radium Girls · Furious Hours |
| 10 | 29.3s · $0.086 | 24.6s · $0.085 | Ghost Wall · The Prince of Mist · Lolly Willowes |
| **Median** | **25.0s** | **26.1s** | |
| **Mean** | 25.6s · $0.083 | 27.5s · $0.090 | |

Times are the trace's server-side totals, as in the Oct 22 table.

**Findings:**
- **The gateway works live:** 6 of 6 cases returned 3 picks, with Sonnet 5 on every case and Haiku 4.5 where a later step fired (cases 8 and 9). The models column confirms the slots resolved to today's settings.
- **Speed and cost are within run-to-run noise.** Faster in 3 cases, slower in 3. Case 9's 37.2s is the outlier; the Oct 22 run showed the selection call alone varying 10.8–20.4s with its thinking. Since the requests are byte-identical, the gateway itself can't change what the model does; one run per case can't separate a 1–2s difference from noise.
- **Known quality issues, unchanged and not caused by this PR:** case 5 drifted to famous picks (*The Thursday Murder Club*, *Good Omens*), the core "obvious picks" problem; *Sátántangó* appeared in two cases (6 and 8); case 8 picked Izzo's *Garlic, Mint & Sweet Basil* again (open question 8.6).

---

## 2026-10-22 — Question core: what each question contributes (cases 1, 5, 6, 8, 10 + mood vs anchor)

**Question:** which of today's questions actually move the picks? Each case was rewritten as structured answers (anchor, why, appetite, mood, length, turn-off; appetite inferred, since no case states it) and joined with spec §4f's fallback template. Each case ran twice with all answers, then once with each answer removed, on the live engine. Branch `experiment/question-core`. **Spend: $2.37** (28 runs). One run per removal; not scored against the rubric.

**Findings:**
- **Mood beats the anchor.** Without mood/length, case 5 ("light and quick") got *Les Misérables* and *And Quiet Flows the Don* (table overlap with the full runs 0.14, against 0.69 between the two full runs). With a cozy mood, the Blood Meridian anchor got *A Psalm for the Wild-Built*; without the mood, *Pincher Martin* and *Hunger*.
- **Turn-off is decisive when relevant.** Without "not full horror", case 10's tags switched to Horror and the picks went to *The House on the Borderland* (overlap 0.46 vs 0.93). Case 6 picked no fantasy without "no fantasy", since "literary fiction" already steers away.
- **Anchor, why and appetite had no effect beyond normal variation** in any case tested. Appetite had none in 5 of 5. Caveat: every appetite value was inferred and mid-scale.
- **Mood-to-catalog check (free):** gripping, unsettling and funny map well to Open Library subjects. Cozy, quiet, dark and romantic don't (the "dark" subject is dark-romance erotica; cozy_mysteries holds 12 works). Page counts exist for 87–100% of books; edition counts don't separate modern familiar books from deep cuts.
- **Outcome:** decision 2.20 (new question core).

Full results: [research: question core audit](../research/question-core-audit-2026-10-22.md).

---

## 2026-10-22 — Fix PR 1: card split, streaming, cache and mood (cases 1, 5, 6, 8, 9, 10)

**Change:** since the Oct 21 run below, choosing and writing are separate calls (decision 8.10). The selection call is streamed, and each pick's lookup and card start as soon as it arrives (8.11). The selection call assigns distinct moods (8.12). Open Library subject lists are cached for 24h, Open Library calls time out at 5s, the Hardcover pool has a 5s deadline (6.11), and the fixed instructions use the prompt cache. Same table-setting, grounding check, pick lookup and description check. Cases 1, 5 and 6 ran Oct 22 (UTC, evening of Oct 21 Eastern), and 8, 9 and 10 the next evening, after the dev workspace's spend limit was raised. **Spend: $0.50** for the run ($3.07 for the whole PR, against a $4 cap). One run each; not scored against the rubric.

| Case | main | Card split, not streamed (Oct 21) | This PR |
|---|---|---|---|
| 1 | 30.0s · $0.083 | 31.1s · $0.095 | 25.1s · $0.088 |
| 5 | 25.2s · $0.062 | 22.9s · $0.074 | 23.6s · $0.073 |
| 6 | 30.3s · $0.072 | 25.1s · $0.079 | 19.8s · $0.084 |
| 8 | 24.0s · $0.069 | 31.8s · $0.111 | 31.0s · $0.089 |
| 9 | 19.4s · $0.072 | 25.5s · $0.082 | 24.9s · $0.076 |
| 10 | 18.3s · $0.077 | 22.3s · $0.083 | 29.3s · $0.086 |
| **Median** | **24.6s** | 25.3s | **25.0s** |
| **Mean** | 24.5s · $0.073 | 26.4s · $0.087 | 25.6s · $0.083 |

Times are the trace's server-side totals (the Oct 21 table below used the driver's clock, a few tenths higher).

**Findings:**
- **Speed is level with main, not better.** The branch is faster in 3 of 6 cases and slower in 3. It's well ahead of the first structured-output run (mean 42.2s), but the condition set for merging, beating main, isn't met.
- **The selection call's thinking sets the time.** It ran 10.8–20.4s, tracking its thinking (638–1,560 tokens). Cases 8 and 10 thought the most (1,406 and 1,560) and were the slowest. Main's single final call varied just as much (13.9–24.3s), so one run per case can't separate a 1–2s change from run-to-run noise.
- **Streaming saved about 1s.** The model thinks first, then writes all three picks within its last ~2s, about 1s apart. The last card finished 3.9–5.1s after the selection ended (4.8s without streaming).
- **Cache works:** subjects already fetched by an earlier request returned in 8–12ms (in case 6, all but one).
- **Mood fix works:** distinct moods in all 6 cases (e.g. case 10: eerie, haunting, chilling).
- **Hardcover deadline worked live:** in case 1 Hardcover's connection hung for 10s; the request went on without it at 5s and returned picks.
- **Output:** 18 of 18 picks grounded on the first attempt; responses 2.5–2.9 KB. The shortening call never fired. Catalog descriptions reached 16 of 18 card writers.
- **Case 8 picked Izzo's *Garlic, Mint & Sweet Basil* again** (the essay collection from the Sept 23 baseline). The description check caught it and rewrote `why` and `angleText` as criticism, adding 3.6s. The hook still calls it "weary noir", since the check doesn't read the hook. The pick is a poor fit for a reader who wants to inhabit a place; this is open question 8.6 (replace or re-describe).

Traces: `scratchpad/traces/*stream1022*` (cases 1, 5, 6; the 8, 9, 10 files under that tag are the spend-limit failures) and `*stream1022b*` (cases 8, 9, 10); main is `*before1021*` and the card split is `*speed1021*` (local, not committed).

---

## 2026-10-21 — Table size: does a smaller table make selection faster?

**Question:** the selection call reads about 400 books. Does showing it fewer make it think less, and what does that do to the picks? Each case made one search and one fetch of every list, then built three tables from those same lists, with one selection call per table. A (control) is each Open Library subject list's top 100, as today. B is a random 40 of each top 100. C is a random 30 of the top 100 plus a random 20 of results 101–200. Free-text results and the Hardcover pool were the same in all three. Cards weren't written. **Spend: $0.82.**

| | A: top 100 (today) | B: random 40 | C: 30 + 20 deeper |
|---|---|---|---|
| Table size (median books) | 418 | 211 | 257 |
| Selection thinking (median, range) | 1,019 (491–1,603) | 826 (488–982) | 1,064 (612–2,165) |
| Selection call | 14.4s | 12.4s | 15.1s |
| Estimated total (median) | 24.8s | 22.4s | 26.2s |
| Grounded | 6/6 | 6/6 | 6/6 |
| Canon picks (in 4+ of the six A tables) | 5/18 | 6/18 | 5/18 |

The estimated total is a sum of measured parts plus the last run's median lookup and card times, not a timed request.

**Findings:**
- **Halving the table saved about 2s** and removed the slow tail of thinking. Thinking tracks table size only loosely.
- **Deeper pages weren't faster.** C also needs more Open Library calls (a median 0.6s more; one timed out at 5s and was skipped).
- **Pick popularity barely moved** in any version. The selector picks about the same mix from whatever it's shown.
- **C reached books today's table never shows** (5 of 18 picks, e.g. *Felicia's Journey*, *This House of Grief*), and **won Grim's blind read 4 of 6.**
- **Outcome:** the table keeps its full breadth (decision 6.12). Deeper pages are a quality experiment for later; speed comes from elsewhere.

Driver output: `scratchpad/experiments/2026-10-21-table-sample/` (local, not committed).

---

## 2026-10-21 — Fix PR 1: structured engine output (cases 1, 5, 6, 8, 9, 10)

**Change:** the final call is held to a JSON schema (structured outputs), and the response carries only the spec §4b picks. The prompt asks for `hook`, `why`, `angleHeading`, `angleText`, `mood`, cleaned English `title`/`author`, and the pool strings for grounding. `nonObvious` is gone. Same table-setting, grounding check, pick lookup and description check. **Spend: $1.23** ($0.44 before, $0.68 first after-run, $0.11 case 8 rerun, under $0.01 for shortening probes). One run each; not scored against the rubric.

| Case | Before: status · time · KB sent · cost | After: status · time · KB sent · cost |
|---|---|---|
| 1 | 200 · 30.4s · 9.69 · $0.083 | 200 · 38.2s · 2.53 · $0.089 |
| 5 | 200 · 25.2s · 8.07 · $0.062 | 200 · 37.0s · 2.63 · $0.092 |
| 6 | 200 · 30.3s · 7.48 · $0.072 | 200 · 29.8s · 2.82 · $0.084 |
| 8 | 200 · 24.0s · 7.33 · $0.069 | 200 · 88.6s · 2.62 · $0.106 (rerun) |
| 9 | 200 · 19.4s · 6.57 · $0.072 | 200 · 32.7s · 2.71 · $0.076 |
| 10 | 200 · 18.3s · 6.31 · $0.077 | 200 · 26.6s · 2.58 · $0.080 |
| **Mean** | 24.6s · 7.58 KB · $0.072 | 42.2s · 2.65 KB · $0.088 |

**Findings:**
- **Output:** 6 of 6 parse; no thinking, raw model text or code fences in any response (before: thinking in 6 of 6, fences in 5 of 6). About 65% less sent to the browser.
- **Grounding:** all 18 picks grounded on the first attempt.
- **Length limits:** the first after-run reran on overflow at ceilings of 110/40. Case 8 broke them on all 3 attempts by 1–6 characters (hook 113, 116; angleHeading 41, 42) and returned a 502. Ceilings were widened to 120/45, and overflow now gets a shortening call instead of a rerun (decision 8.8). On the rerun, case 8 passed on the first attempt with no field over a ceiling. **The shortening call fired 0 times in the live runs.** Across all 24 picks written, hooks ran 74–116 characters and angleHeadings 22–42; no mood needed trimming.
- **Shortening probe:** a direct call on case 8's real over-target text (Haiku 4.5, ~$0.0015 a call, 2.7–3.5s). It cut the 113-character hook to 82 and the 42-character heading to 35. A third, rejected only for adding "with", led to letting connecting words through. Three forced stress cases (2.5× over) were kept as originals, as designed. One cut shifted meaning slightly ("not hard-boiled cliche" → "not hard-boiled"); code can't catch that.
- **Slower and a little dearer:** passing cases are about 8s slower (+$0.01). The final call writes more: about 1,900–2,600 output tokens against 1,200–2,100 before, for nine fields instead of four. Case 8's 88.6s also includes one Open Library search that took 30.7s.
- **Pick lookup:** every pick with a catalog description got it (18 of 18 before; 17 of 18 after, the miss being *Black Wings Has My Angel*, which has none).
- **Display titles:** case 1's Обломов-style issue didn't come up this run. Case 8 returned "Satantango" for *Sátántangó*: accents dropped from a title whose English edition keeps them.

Traces and driver output: `scratchpad/traces/*before1021*`, `*after1021*`, `*after2-1021*` (local, not committed).

---

## 2026-10-20 — Run 3: canon dampening ± one discovery slot

**Question:** with no AI suggestions, does today's catalog table give more intriguing picks if code dampens the canon (D1), or dampens it and requires 1 of 3 picks from a "deeper shelf" (D2)? Deeper = under 20 Open Library editions and under 250 Hardcover readers, using counts the engine already fetches. Same six cases, one run each. D1 and D2 shared one table per case and were compared with run 1's arm A. Branch `experiment/table-setting`; live engine unchanged. **Spend: $1.36**, plus $0.55 for a stricter version (2 of 3 picks and both reserves from the deeper shelf) that was stopped after three cases. Those results are kept separately and not compared.

| Arm | Canon picks | Median HC readers / OL editions per pick | Picks under the line | Picks repeated across cases | Median cost | Median time |
|---|---|---|---|---|---|---|
| A (today's engine) | 7 of 18 | 167 / 14 | 8 of 18 | 1 | $0.076 | 25s |
| D1: dampening only | 4 of 18 | 195 / 18 | 6 of 18 | 0 | $0.153 | 66s |
| D2: + 1 deeper pick | 7 of 18 | 186.5 / 15.5 | 8 of 18 | 1 | $0.159 | 66s |

- **Neither variant changed popularity meaningfully.** D1 picked fewer canon books, but its picks had slightly more readers and editions than A's.
- **D2's rule rarely bound.** Today's engine already picks about 8 of 18 under the line. The rule never forced a retry, the lower line always had enough books, and the two free picks were also deeper 4 of 12 times.
- **Repeats were already rare:** today's engine repeated one pick across cases (*Sátántangó*).
- **Canon on the table mostly doesn't reach the picks:** about 200 canon books sit on A's tables, but only 7 of 18 picks are canon.
- **Slower and dearer:** most of the gap is the separate write step (about 25s for one call writing five books). Five parallel write-ups would bring the total to about 50s (estimate).
- **Spec output:** no hedge swaps and no hedge phrases. Write-ups parsed cleanly in 11 of 12 runs; 13 small length issues (headings over 30 characters, hooks over 90, one-sentence summaries).
- **Blind read** (Claude's; not fully blind, since it recognized arm A's sets from run 1): a tie. The variants read slightly better in cases 1, 5 and 8, and today's engine in 6, 9 and 10. Every set was a good recommendation. Recurring weakness: some generic "why" lines.
- **Open Library lookup issue:** Open Library's search no longer matches `q=<work id>`. The experiment scripts used that to fill year, cover and pages, so catalog picks in runs 2–3 lost them; run 2's validity counts for catalog picks are affected. Fixed in the script (`key:/works/...`). The live engine is unaffected: its pick lookup reads `/works/<id>.json` directly.

**Lesson:** relevance first. Pushing for less-known picks in code doesn't buy intrigue that today's engine lacks, and it costs speed.

Results and blind files: `scratchpad/experiments/2026-10-20-band/` (local, not committed).

---

## 2026-10-18 — Table-setting experiments (runs 1 and 2)

**Question:** does a smaller, better-aimed table give less predictable picks that are still relevant (decision 4.5)? Same six cases (1, 5, 6, 8, 9, 10). Separate test scripts on the unmerged branch `experiment/table-setting`; the live engine wasn't changed. **Total spend: $4.94** ($2.01 run 1, $2.93 run 2, from the spend ledgers).

**Run 1 — AI proposes + Wikidata prize shelf vs today's engine** (arm A once more, arm B twice per case):
- **Canon on the tables gone:** 202 books in 4+ of 6 cases' tables → 0. The table shrinks from about 495 books to 25.
- **AI suggestions are real:** 0 of 225 invented and no near misses, checked against Open Library and Hardcover.
- **Picks not less popular:** median Hardcover readers per pick 153–162 vs 167; Open Library editions 8–10 vs 14.
- **Slower and dearer:** 74–99s vs 23–30s per case; $0.11–0.12 vs $0.075.
- **Blind read** (Claude's, same model family, so one opinion): roughly a tie. Today's engine found gems from its big pool (*A Beleaguered City*, *The Jakarta Method*); AI picks reached for safe famous books (*Say Nothing*) and sometimes hedged ("should land well").

**Run 2 — hybrid** (today's catalog table + about 25 AI suggestions, canon dampened to 40, deep-cut rule, no-hedging rule; arm C twice per case, compared with run 1's arm A):
- **AI books take over:** about 6% of the table but about 75% of the picks (26 of 36). Canon picks: 0 of 36 (A: 7 of 18).
- **Picks more popular, not less:** median Hardcover readers 214–279 vs 167.
- **"Skip the obvious" didn't hold:** *Stoner* (case 1, both runs) and *Say Nothing* (case 9, both runs) repeated.
- **Slower:** 114–116s and about $0.24 per run. The AI proposal call (about 68s) is the bottleneck; the catalog branch (about 23s) runs inside it.
- **Reliability:** 4 of 267 suggestions were near misses (two Japanese authors filed under Japanese-script names, two title variants), none invented. 2 proposal replies were malformed JSON. No book was marked "not confident", so the hedge-swap safety net never ran.
- **Spec output:** write-ups parsed cleanly in 11 of 12 runs; 9 of 60 headings ran over 30 characters.

**Hardcover lists** (looked at, not used): matching lists are small (mostly 1–15 books), have 0 followers and carry no curator reasons. The most-followed list on all of Hardcover has 50 followers, and the featured lists are canon lists. Parked.

**Prize shelf:** 341 works from Wikidata. Hugo is complete, but Booker 2023–24 and International Booker 2023–26 are nearly empty. A minor booster at best.

**Lessons:**
- The AI is strong on relevance, weak on surprise.
- Prompt instructions don't counter its pull toward popular books, so rules that matter must be enforced in code.
- Canon dampening works on its own.

Results, blind files and spend ledgers: `scratchpad/experiments/2026-10-18-table-setting/` and `2026-10-18-hybrid/` (local, not committed).

---

## 2026-10-17 — First engine trace run (cases 1, 5, 6, 8, 9, 10)

**Run:** the first run with the per-request debug trace (`ENGINE_TRACE=1`, PR #9). Six cases through the live route, all HTTP 200 on the first attempt. **$0.44 total** (about $0.07 a case), 18–32s each. Cost is measured, not estimated: the trace prices every model call. Not scored against the rubric; this records what each stage does.

**Findings by stage:**
- **Open Library search:** the free-text search returned 0–2 books in all 12 searches (0 in 6). Three subject lookups came back empty: `translated_literature`, `place_fiction`, `atmospheric_fiction`. Apart from three thin ones (3–7 books), every other subject hit the 100-book cap.
- **Model loop:** every case made one round of 2 parallel searches, then answered. It never searched again, even after empty results.
- **The same table across cases:** 203 books were in the candidate pool of 4 or more of the 6 cases, mostly canon titles from broad subjects like `literary_fiction`.
- **Hardcover:** 2–13% of the pool and 0 of 18 picks. Relevance scores ran 1–5; most retrieved books scored 1 and were cut below the floor of 2. Cases 1 and 6 got the identical 18-book Hardcover pool (case 8's 5 books were all in case 10's too).
- **Final call:** reads 375–520 distinct candidates across its two searches and is about 87% of each case's cost.
- **Output:** code fences in 4 of 6 answers (cases 1, 6, 8, 9).
- **Accuracy:** no wrong-book blurbs. All 18 were checked against their catalog descriptions and subjects; *Black Wings Has My Angel* has no catalog description, so it couldn't be checked. The description check never ran (no pick carried the criticism hint). No emoji echo: case 10's emoji didn't come back in the output.
- **Trace quirk:** a model call that fails returns no token usage, and the trace then lists the model under `unpricedModels` even though it is priced. Totals are unaffected.

Traces and the driver output: `scratchpad/traces/` and `scratchpad/eval-run-trace-2026-10-17.json` (local, not committed).

---

## 2026-10-17 — Taste-curated source research

**Question:** are there sources picked by people with taste that we could add to what the final step chooses from?

**Wikidata** (free, CC0):
- About 374 prize books from 2012–2026. Good coverage for the Booker (~80% of longlists) and Hugo (~90%); partial for the International Booker (~60%); thin for the National Book Award, Women's Prize and Edgar.
- 105 non-English books, which fills the empty `translated_literature` subject.
- Original-language title on 85%, language on 95%, Open Library ID on 63%.
- Queries take 0.1–0.7s; the slowest took 5.5s.
- Some award dates are wrong.
- **Verdict:** use it as a "prize shelf" booster, not a main source. Longlists fit the north star better than winners.

**Hardcover curated lists:** blocked, because the current token lacks the `read:lists` scope. Lists carry a name, description, follower count, featured/ranked flags and a curator's reason for each book.

**Held or skipped:**
- **Indie Next and LibraryReads:** good taste, but no data feed found, so maybe a hand-picked shelf later, after a terms check.
- **NPR Books We Love and Bookshop.org lists:** no public data access, so hold.
- **NYT Books API:** mostly bestsellers, which means popularity, and its terms aren't read yet, so skip.
- **Curated publishers** such as NYRB, New Directions, Persephone, Pushkin and Archipelago: no feed, so maybe a hand-written "trusted publishers" boost later.

**Principle:** keep where candidates come from (taste) separate from where facts come from (Open Library and Hardcover, for covers, year, pages and ISBN).

**Next experiment:** rerun cases 1, 5, 6, 8, 9 and 10 with "AI proposes about 20–30 candidates within the reader's mood, catalogs verify (the existing grounding check)", plus the Wikidata prize shelf and a varied-trio rule. Compare against the Oct 17 traces on repeats across cases, table size, cost and time. Readers judge intrigue later.

---

## 2026-09-29 — Candidate catalog hidden from the model (`fix/hide-pick-sources`)

**Change:** `sources` is no longer in the `search_books` tool result; the model now sees `{ title, author, subjects }` per candidate. `sources` stays on the internal merged record, so grounding, pick-source logging, and ID tracing are unchanged.

**Result:** cases 1/5/8/9 through the live route, all HTTP 200 on attempt 1, no grounding failures. 1/12 picks from Hardcover (case 9, *The Radium Girls*), in line with its ~7–10% pool share. A regression check, not a bias measurement.

**Caveat:** source isn't fully hidden. Hardcover subjects are plain-word reader tags ("slow burn"); Open Library's are underscore slugs ("domestic_fiction"). Not normalized: the Sept 17 stress test showed no evidence of bias against Hardcover books (see progress log, Sep 17).

---

## 2026-09-26 — Wrong-book description fix: post-selection verification, gated on hard evidence (PR #6)

Follow-up to the Sept 23 pre-launch blocker: case 8 described Izzo's *Garlic, Mint & Sweet Basil* (an essay collection) as a noir novel with an ex-cop protagonist.

**Root cause, confirmed:** each candidate reaches the model as `{ title, author, subjects, sources }` only — no description, year, or work ID, and the subjects are at most 2 (often just the subject slug the model itself searched with). The model picks from the pool correctly but describes each pick from memory, so it can conflate works by the same author. The grounding check confirms a title is in the pool, not that the description matches the book. Open Library already had the evidence: Izzo's work record carries 8 subjects, 4 of them "… history and criticism".

**Design (merged as PR #6):**
- **ID plumbing:** OL work key + Hardcover book ID carried internally through the merge (a book in both sources keeps both), stripped before the model sees the pool — model input unchanged.
- **Lookups on final picks:** after grounding, each pick's OL work record and Hardcover record are fetched in parallel (5s timeout each, never blocks the response). Runs for every pick; the data is also meant for cards.
- **Check-and-rewrite, gated:** only picks whose OL subjects trigger the *criticism form hint* (2+ or 25%+ of the first 30 subjects contain "history and criticism" / "criticism and interpretation") go to one `claude-haiku-4-5` call, which rewrites `why`/`nonObvious` if they contradict the catalog facts. Every other pick passes through unchanged ("not checked — no hard signal"); a request with no hinted pick makes no model call. Any failure returns the original text unchanged.

**Tuning history, brief:**
1. Ungated check on all 3 picks: caught Izzo, but rewrites kept invented details from the wrong blurb → required rewrites to use only the provided facts.
2. Replays on a fixed 7-pick set (case 8 + today's cases 1/5): false positive on Brookner's *Strangers* ("character study rather than a plotted novel" read as a plot contradiction). Three prompt/code rounds — factual-error-types-only rule, required error type + quoted evidence, code-verified quotes — fixed *Strangers* but lost Izzo; adding the form hint as an explicit fact line recovered Izzo. Best ungated result: all target picks correct on every completed run.
3. **Key lesson:** that strong replay score didn't transfer. On the first fresh live picks, the ungated check made 2 rewrites and no real catches: *Oblomov* flagged for "tragedy" vs the catalog's "comedic" (a tone judgment), and **an accurate *Los informantes* blurb was made wrong** — the catalog description covers a different thread of the novel, so the checker quoted it as a "contradiction" and the rewrite removed the book's central event. Genuine quotes can't distinguish "the catalog omits this" from "the catalog contradicts this". Tuning on a small fixed set was overfitting to it. Instead of more prompt rounds, the check was gated on the one hard, code-computable signal the data supports.

**Sonnet 5 tested and rejected:** same frozen inputs, prompt C. All 9 calls exceeded the 8s timeout; with the timeout lifted, median 11.3s (7.4–21.5s), one call hit max_tokens, and it wasn't more accurate (22/24 completed vs Haiku's 24/27 on the corrected targets; it missed *Paris Trout* outright).

**Final results (gated, Haiku):** replay on frozen inputs, 15 picks × 3 runs (Sept 23 case 8, cases 1 and 5, and both live requests with *Oblomov* / *Los informantes* restored to their original text): **45/45 on target** — Izzo rewritten every run (citing the catalog note; rewrite describes it as criticism of noir), every other pick unchanged and byte-identical. Across the 31 unique Sept 23 baseline picks, only Izzo carries these subjects (4/8; no other pick has any).

**Added latency per request:**

| Request | Lookups | Check | Total |
|---|---|---|---|
| No hinted pick (the common case) | 0.4–5.0s | skipped, no model call | lookups only |
| One hinted pick | 0.4–5.0s | 2.6–3.2s (Haiku) | ≈3–8s |

**Known limitations:**
- **Series-volume mix-ups go out uncorrected.** *Adrian Mole*'s pool record was a later volume ("Aged 30¼") while the blurb described the teenage diary; the ungated check caught it 3/3, the gate skips it (no form hint).
- **Errors catalog data can't show.** *Paris Trout*'s blurb calls it "the small Georgia town of the title"; Trout is the protagonist. The facts (no plot description, subjects only) can't reveal that.
- **Borderline verdicts shift with prompt wording.** *Paris Trout* went from flagged 3/3 to confirmed 3/3 when an unrelated line was added for a different pick. Anything outside the hard gate should be treated as unreliable.
- **Lookup timeouts.** Open Library latency ranged ~0.2s to 7s+ during testing; a pick whose lookup times out has no facts and can't get a hint. Form-hint thresholds are also provisional — one positive example.

**Deferred question:** when a rewrite reveals that a pick no longer fits the request, should it be replaced rather than just re-described? Izzo's corrected blurb is accurate, but a critical study of noir doesn't serve case 8's ask for an immersive sense of place — the honest rewrite exposes a relevance miss the check can't fix.

Replay scripts, frozen inputs, and results: `scratchpad/pick-check-*` (local, not committed).

---

## 2026-09-23 — v0 baseline scoring (post grounding fix, PR #5)

Rubric scoring of the Sept 23 baseline run (raw output: `docs/quality/results-history.md`, "v0 baseline — Sept 23, 2026 — post grounding fix (PR #5)"). Same 4-point scale and dimensions as prior scorings (fail/weak/good/excellent).

| Case | Relevance | Non-obvious | Range | Real & correct | Traceability | Variety |
|---|---|---|---|---|---|---|
| **1** | excellent | good | excellent | excellent | excellent | good |
| **2** | excellent | good | good | excellent | excellent | weak |
| **3***| good | weak | good | excellent | good | good |
| **4** | good | excellent | excellent | excellent | good | excellent |
| **5** | excellent | good | good | good | excellent | good |
| **6** | excellent | good | excellent | excellent | excellent | weak |
| **7a***| excellent | weak | good | excellent | excellent | good |
| **7b***| good | good | good | good | good | good |
| **8** | excellent | good | good | weak | good | weak |
| **9** | excellent | weak | good | good | excellent | weak |
| **10**| excellent | excellent | excellent | excellent | excellent | excellent |

*single-turn stand-ins until the question-flow UI exists.

**Findings:**

- Grounding fix confirmed: 11/11 HTTP 200 on attempt 1, zero validator rejections, 33/33 picks in-pool.
- **PRE-LAUNCH BLOCKER (not a v0 blocker):** case 8 picked Izzo's "Garlic, Mint & Sweet Basil" (an essay collection) but described it as a noir novel with an ex-cop protagonist — that's his Marseille Trilogy. The validator checks that the title is in the pool, not that the description matches the book. Hypothesis, unverified: candidates reach the model with minimal metadata, so it describes from memory and conflates works by the same author.
- Cross-case repeats within one run: *The Memory of Love* (cases 2, 6), *Paris Trout* (cases 6, 8). Across runs: *Los informantes* (case 2), *Sátántangó* recurring, *Say Nothing* returned in case 9. Same-input repeats across runs are acceptable; cross-case repeats suggest pool size alone doesn't produce selection variety. Not yet investigated.
- Case 10's recurring pair (*We Have Always Lived in the Castle* + *The Little Stranger*) is gone.
- Non-obviousness weak in cases 3, 7a, 9 (*A Fine Balance*, *A Gentleman in Moscow*, *Say Nothing*). Case 3's `nonObvious` text makes an unverified obscurity claim, breaking the August rule.
- Case 4's reasoning cites a preference not in the input ("leaves a mark rather than a comfort read") — likely leaking from system prompt taste rules.
- Hardcover: 0/33 picks, but its share at final selection was only 2–10% (case 8's 37% was round 1 only). Exception: case 4 got 0 Hardcover candidates in every round — likely a fetch or tag-mapping failure, not yet checked.
- Card-UX data quality (not an engine issue): raw OL metadata leaks into display — author 夏目漱石 (*Kokoro*), *Oblomov* fully in Cyrillic, "Jerome Klapka Jérôme", "Wright, Tom (Wall Street Journal reporter)" with co-author missing.
- Scoring caveat: award/popularity facts from assistant knowledge; only the Izzo error was web-verified.

**Status:** engine considered done for v0 with documented limitations, pending the read-only check below.

---

## 2026-09-20 — Grounded-picks enforcement — full eval-set re-run: 10/11 delivered, but the new validation falsely rejected legitimately grounded picks (accents, subtitles) — one case returned a 502

Full 11-case re-run of `docs/quality/eval-set.md` (same inputs, same sequential method as the 2026-08-04 run) against branch `feat/enforce-grounded-picks` (PR #5, commit 939cb46): prompt now requires all 3 picks to come from the retrieved pools, and `lib/merge/pickGrounding.ts` checks every pick with the merge's own `dedupKey`, retrying up to 3 attempts, then a clean 502. Every pick's source (OL/HC) comes from the route's per-attempt console log, parsed per case by `scratchpad/run-eval-grounded.mjs`. Raw output: `scratchpad/eval-run-grounded-2026-09-20.json`; rejection classification: `scratchpad/classify-grounding-rejections.cjs`.

**Headline: the prompt change worked; the validation check is the problem.** Across all 14 generation attempts (42 picks) there were **0 truly ungrounded picks** — the model kept to the candidate pool. But the check rejected **5 picks, all 5 of which were legitimately in that attempt's pool** (false rejections). That cost one retry in case 4 and produced a **502 in case 3 with a fully grounded answer withheld**.

| Case | Delivery | Attempts | Sources (picks 1/2/3) | Relevance | Non-obv. | Range | Real & correct | Traceability | Variety across sessions |
|---|---|---|---|---|---|---|---|---|---|
| **1** Rich, clear | pass | 1 | OL / OL / OL | excellent | good | excellent | excellent | excellent | excellent |
| **2** Anti-mainstream profile | pass | 1 | OL / OL / OL | excellent | good | excellent | excellent | excellent | weak† |
| **3** Vague input | **FAIL — clean 502** | 3 | — (no picks returned) | not scored | not scored | not scored | not scored | not scored | not scored |
| **4** Explicit anti-mainstream | pass | **2** | OL / OL / OL | excellent | good | excellent | excellent | good | excellent |
| **5** Contradictory signals | pass | 1 | OL / **HC / HC** | good | good | excellent | excellent | excellent | excellent |
| **6** Hard turn-off | pass | 1 | OL / OL / OL | excellent | good | excellent | excellent | excellent | weak† |
| **7a** Rejection→clarify | pass | 1 | OL / OL / OL | excellent | good | good | excellent | excellent | good |
| **7b** Rejection→clarify→widen | pass | 1 | OL / OL / OL | good | good | good | excellent | good | excellent |
| **8** Texture-match | pass | 1 | OL / OL / OL | excellent | excellent | good | excellent | excellent | excellent |
| **9** Genre fidelity/expansion | pass | 1 | OL / OL / **HC** | excellent | good | excellent | excellent | excellent | excellent |
| **10** Creative-framing-only | pass | 1 | OL / OL / OL | excellent | weak | good | excellent | excellent | weak† |

Delivery pass rate **10/11 (90.9%)**. Final-pick sources across the 10 delivered cases: **27 OL, 3 HC** (HC picks in cases 5 and 9 only; no OL+HC overlaps among final picks). Same 4-point scale and dimensions as the 2026-08-02 scoring (fail/weak/good/excellent).

† Variety, same standard as the 2026-08-02 scoring: weak = a title recurring across structurally distinct cases in the same run, or a staple pair recurring across prompt versions. *Los informantes* (Vásquez) appears in both case 2 and case 6; case 10 again returned *We Have Always Lived in the Castle* + *The Little Stranger*, the same pair flagged in the Prompt v3, 2026-08-01 and Prompt v4 results. (Case 7a is "good," not weak: 2 of 3 picks repeat the 2026-08-04 run for the identical input, but that's relevant repetition, not a cross-case cluster.)

### The false rejections (the important finding)

Every rejected pick was checked against the OL pools actually logged for that attempt (`scratchpad/query-log.json`, tagged `grounded-<case>`), matching tolerantly. Two distinct mechanisms, both artifacts of exact-key matching, not model behavior:

- **Unicode normalization — *Sátántangó* (Krasznahorkai), cases 3 (attempts 1 and 2) and 4 (attempt 1).** Open Library stores the title decomposed (`a` + U+0301); the model emits the composed form (`á`, U+00E1). `normTitle`'s `[^\w\s]` strip removes composed accented letters outright (`"stntang"`) but keeps the base letter of decomposed ones (`"satantango"`) — identical on screen, different keys. Not a new bug: it's the merge's existing normalizer, now load-bearing because the check reuses it. It also means OL/HC dedup silently misses accented duplicates (not investigated).
- **Long OL subtitle — *What It Means When A Man Falls From The Sky* (Arimah), case 3 (attempts 2 and 3).** The pool title is "…Sky: The most acclaimed short story collection of the year"; the model dropped the subtitle despite the "copy exactly" instruction, so the keys differ.

Case 3 ("Just something good to read.") hit one of these in every attempt, so all 3 attempts failed and the request ended in a 502 even though every book the model chose was in the pools it had been shown. Case 4 lost ~1 min to one wasted attempt. Roughly 150s of the 554s total went to attempts that were false rejections.

Minor related weakness (not triggered as a failure): the author half of the key is the last whitespace token with non-`\w` stripped, so a non-Latin author (case 1's *Kokoro*, author shown as 夏目漱石) yields an empty author key — the check would accept any pick titled "Kokoro" regardless of author.

The earlier verification run (case 10, same session) did produce one **true** catch — *El Príncipe de la Niebla* was not in that attempt's pools and was correctly rejected and replaced — so the check is doing real work; it just also needs to stop rejecting real matches.

### Other findings

- **Thin/empty pools are common, and the model mostly recovers.** 15 of the run's merged pools were ≤30 candidates: cases 2 (6), 3 (30×4 — OL returned nothing, HC only), 4 (8, and an empty pool of **0** four times), 5 (24), 7a (9), 7b (7), 9 (30). Cases with thin first rounds generally re-searched and delivered. Case 3 is the only case where thinness plausibly mattered, and its failure was the false-rejection bug above, not an empty pool — but it's the case most likely to hit a *true* too-small-pool problem, so the separate thin-pool investigation is still warranted.
- **Non-obviousness looks better than the 2026-08-02 baseline in cases 6, 8, 9** (case 6 avoided *Disgrace*; case 9 avoided *Say Nothing*; case 8 no longer leans on the decorated picks) and is unchanged for case 10. This run doesn't isolate why — the non-obviousness prompt rules weren't touched, and picks vary run to run — so treat as a single-sample observation, not an effect of this change.
- **Cases 3, 7a, 7b remain single-message stand-ins** for follow-up/rejection/widen mechanics that aren't built (per CLAUDE.md); same caveat as prior scoring. Case 3 is unscored: no picks were returned.
- **Scoring caveat:** rubric scores above are the assistant's own judgment. "Real & correct" was checked against the assistant's knowledge of each book (all 30 returned picks are real titles by the stated authors; no invented claims noticed), **not** re-verified against external sources as the July/August scorings were — worth a spot-check before treating them as final. *Hotel du Lac* and *The Little Stranger* are Booker winner/shortlisted books whose `nonObvious` text doesn't mention it (same pattern as the 2026-08-02 case 10 note); no false reception claim.
- **Time/cost:** driver wall time 561s (sum of per-case 554s; 26–116s per case, 92s for the 502); 14 generation attempts. Cost is not tracked — the route discards usage from retried attempts and doesn't sum rounds; the final round alone averaged ~22k input / ~1.5k output tokens per delivered case (a lower bound, not a total).

Status: **not ready to merge as-is.** The grounding constraint itself is effective, but the validation's false rejections turned a fully grounded answer into a user-facing 502. Proposed fix (not applied — needs a decision): make the check tolerant of (a) Unicode form/diacritics (NFKD + strip combining marks on both sides) and (b) subtitles (compare the title up to the first colon/parenthesis), and treat an empty author key as unmatched. Do it inside `pickGrounding.ts` only, leaving `mergeCandidatePools.ts` untouched; whether the merge's own dedup should get the same normalization is a separate call. Then re-run cases 3 and 4 (and spot-check a couple of passing cases) to confirm no true ungrounded picks slip through the looser match.

**Update, same day — fix applied and re-verified (`ac51f69`):** tolerant key implemented in `pickGrounding.ts` as proposed (Unicode-folded, title up to first colon/parenthesis, empty title/author never matches; also keeps letters of any script). 22 unit checks pass (the real failing strings, plus guards that the earlier truly-ungrounded picks are still rejected). Live re-run of cases 3, 4, 1, 8: all HTTP 200 on attempt 1, all picks OL-sourced, no retries; cases 4 and 8 each picked *Sátántangó* (model precomposed vs pool decomposed) — the old key would have rejected both. (A first attempt at this re-run was invalid — Open Library was unreachable and every pool was empty — and was redone after recovery.) The other 7 cases were not re-run after the fix. Raw: `scratchpad/eval-run-grounded-fix-verify-2026-09-20.json`. PR #5 is ready for review; merge is a separate decision.

---

## 2026-08-04 — Narrow-pool clustering traced to subject-endpoint determinism; free-text search investigated and abandoned

Followed up on the 2026-08-03 entry's flagged next step: extended `search_books`'s temporary diagnostic logging (`lib/tools/searchBooks.ts`) to record each call's full pool contents (title + author per candidate), not just `poolSize`. Ran a narrowed eval — cases 3, 4, 6, and 8 only, the ones that had shown clustering or near-clustering in the prior two runs — via a new `scratchpad/run-eval-narrow.mjs` driver, to get pool-content evidence fast without a full 11-case run.

That run didn't reproduce a repeated final recommendation across the four cases, but *The Memory of Love* (Forna) — the title that clustered in cases 6/8 on 2026-08-02 — showed up again, this time appearing in both case-3's and case-8's raw candidate pools (though only recommended in case-3). That gave a concrete instance to resolve the 2026-08-03 entry's open question: genuine retrieval overlap vs. the model selecting outside the pool it was shown. Traced it definitively to the former. Both calls independently guessed `subject="literary_fiction"` despite very different free-text queries ("literary fiction acclaimed" vs. "atmospheric setting morally complex characters"), and `fetchSubjectResults` hits Open Library's `/subjects/{slug}.json` endpoint, which returns a static, deterministically-ordered listing that's largely insensitive to anything in the free-text call. Reconstructed per-source attribution for all 13 calls in the run by re-querying each logged `query`/`subject` pair separately and matching against the logged pool (`scratchpad/pool-source-attribution.json`): in both the case-3 and case-8 calls that shared `literary_fiction`, the subject endpoint contributed 99–100% of the pool while the free-text search contributed ~1%, and *The Memory of Love* itself came from the subject endpoint in both, not the free-text search, in either. **Root cause is retrieval-breadth (the subject guess converging on a shared static listing), not model-selection** — the 2026-08-03 entry's two candidate explanations are now resolved in favor of (a).

That pointed at the free-text side as underpowered rather than as a lead worth chasing on its own, so investigated directly whether `/search.json` could be fixed instead of just weighted down further. Tested abstract-mood queries from tonight's near-zero-result calls ("quietly devastating literary novel," "underrated novel voice unusual structure," etc.) against literal/concrete rewrites (specific plot elements, comparable author names, setting descriptors) via direct `curl` against the live endpoint. No meaningful difference — 9 of 12 concrete rewrites still returned 0 hits. Isolated the actual mechanism instead: `/search.json` applies an implicit AND across every space-separated term with no relevance-style OR fallback (confirmed directly: `devastating literary novel` → 0 hits, `devastating OR literary OR novel` → 414,913 hits with identical terms). Hit counts collapse almost geometrically as word count increases — `cult novel` → 238, `cult classic novel` → 12, `cult classic strange novel` → 1 — independent of whether the added words are abstract or concrete. The tool's own query-field instruction ("2-5 keywords") sits inside the range where this collapse is already underway.

Even queries that do return meaningful hit counts don't provide taste-aware relevance: pulled the first 15 results for two non-zero broad queries. `literary novel` (5,397 hits) returned a roughly even mix of genuine literary fiction (*Giovanni's Room*, *Atonement*, *The Poisonwood Bible*) and mainstream commercial/genre bestsellers (*It*, *The Midnight Library*, *Daisy Jones & The Six*) — "literary" is applied as a loose subject tag even to genre work (Jeff VanderMeer's *Annihilation*, a Nebula-winning horror/sci-fi novel, is tagged "Literary"). `cult novel` (238 hits) was worse: *1984*, *Interview with the Vampire*, and a *Batman* graphic novel all matched — "cult" keys off the *Cults*-as-subject-matter tag as much as "cult classic" reputation, surfacing exactly the famous, mainstream, over-recommended titles this project exists to steer away from. Confirms `/search.json` is doing literal word co-occurrence across title/author/subject text, not anything resembling genre- or taste-aware matching.

Status: root cause of the narrow-pool clustering fully identified (subject-endpoint determinism on shared tag guesses, not a model-selection bug). Decision made: free-text `/search.json` is not fixable for this use case with query-wording changes and should be deprioritized or dropped rather than continued to be tuned — the AND-join and generic-metadata-matching behavior are structural, not a phrasing problem. Next direction: focus on the subject endpoint specifically — investigate whether `/subjects/{slug}.json` supports pagination (an `offset` param, and how deep each subject's catalog actually goes) and whether having the model request more than one subject tag per call (since taste inputs often don't map cleanly to a single tag) would address the clustering without needing free-text search to carry any of the relevance burden. Diagnostic logging and both eval-run scripts (`scratchpad/run-eval-narrow.mjs`, `scratchpad/attribute-pool-sources.mjs`) left in place for that follow-up.

---

## 2026-08-03 — Query-construction hypothesis tested and weakened

Added temporary diagnostic logging to `search_books` (query, subject, poolSize, tagged by eval case — see `lib/tools/searchBooks.ts`, `lib/tools/index.ts`, `app/api/recommend/route.ts`) to test the leading hypothesis for the narrow-pool clustering documented below: that structurally different taste inputs were converging on similar `search_books` queries, and that similarity in query text was driving the repeated-title pattern. Ran the same 11 `eval-set.md` cases once against the current prompt with logging active. Raw output: `scratchpad/query-log.json` (36 logged calls) and `scratchpad/eval-run-results.json` (full recommendations per case).

Two findings:

- **The specific pairing that clustered twice last session (cases 6 and 8, both landing on *The Memory of Love*) didn't repeat this run.** Case 6 → *Hunger*, *The Informers*, *The Assistant*; case 8 → *Sátántangó*, *Paris Trout*, *The Garden of Evening Mists* — no overlap between them, and *The Memory of Love* didn't appear in either (it turned up in case 4 instead). Their queries still overlap in subject/theme this run (both hit `literary_fiction` + `psychological_fiction`, both orbit "morally ambiguous/complicated character") even without matching vocabulary — so the two cases remain structurally close in query space, they just didn't land on the same title this time.
- **More significant: the one title that did repeat this run — *Sátántangó* (Krasznahorkai), cases 4 and 8 — came from queries with no meaningful overlap.** Different subjects (`translated_literature`/`magical_realism`/`literary_fiction` vs. `literary_fiction`/`psychological_fiction`), different vocabulary, no shared free-text terms. Two genuinely dissimilar queries still converged on the same title.

That second finding weakens the query-construction hypothesis: the clustering doesn't clearly track query similarity. Case 4 and case 8 prove a repeated title can happen without similar search terms, which means query-text convergence isn't a necessary condition for the pattern — even if it may still be a contributing factor in cases like 6/8 where the queries *are* close.

**Natural next step, flagged not yet done:** extend the logging to capture full pool contents per call (not just `poolSize`), so a repeated title can be checked against whether it was actually present in both cases' retrieved pools. Two different root causes look the same from title-overlap alone but require different fixes: (a) genuinely overlapping Open Library results across dissimilar queries (a retrieval-breadth problem — same books keep surfacing regardless of query wording), vs. (b) the model converging on a title it wasn't even shown in one of the two pools (a model-selection problem — trained-knowledge bias overriding the grounded candidates). Pool-content logging would distinguish these directly instead of continuing to infer from query text alone.

Status: hypothesis tested and weakened. Root cause still open — needs the pool-content logging above before it can be narrowed further. Diagnostic logging left in place (not removed) for that follow-up run.

---

## 2026-08-02 — Narrow-pool finding reframed: a general clustering tendency, not a fixed offender list

While rescoring the Prompt v4 run (docs/quality/results-history.md), found *The Memory of Love* (Aminatta Forna) clustering across 4 of 11 cases. Ran the same 11 `eval-set.md` cases a second time, back to back, against the identical Prompt v4 SYSTEM_PROMPT (no prompt changes between the two runs) specifically to check whether that clustering was a one-off artifact of a single `search_books` call or a repeatable pattern.

It's repeatable, but the specific title isn't fixed:

- **Run 1:** *The Memory of Love* in 4 of 11 cases (2, 3, 6, 8); *Oblomov* in 2 (1, 2); *Hunger* in 2 (3, 6). 5 of 11 cases shared a title with another case in the same run.
- **Run 2 (identical prompt, immediate rerun):** *The Memory of Love* in 3 of 11 cases (4, 6, 8); *The Garden of Evening Mists* in 2 (3, 8); *The Informers* in 2 (4, 6). 4 of 11 cases shared a title with another case in the same run.

*The Memory of Love* clustered in both runs, and specifically landed in cases 6 (hard turn-off) and 8 (texture-match) both times — the same two taste profiles, independently, twice. But *Oblomov* and *Hunger* (Run 1's other clustering titles) didn't recur in Run 2, and *The Garden of Evening Mists* / *The Informers* (Run 2's other clustering titles) weren't part of Run 1's cluster. So the magnitude of the problem is stable (4-5 of 11 cases per run share membership with another case), but which titles fill that role shifts between otherwise-identical calls.

This is a reframing of the existing finding, not a new problem. It's the same underlying issue first observed 2026-07-08 (*So Long, See You Tomorrow* / *Convenience Store Woman* / *Independent People* recurring 2-3x each) and confirmed to persist after grounding on 2026-08-01 (*Satantango* recurring 2x). What tonight's two-rerun comparison adds: the specific "offender" titles were never really the problem — they're symptoms of a general tendency for the model (even grounded against a real, shuffled `search_books` candidate pool) to converge on a small number of go-to answers per run, and that tendency is stable in magnitude even though its specific targets rotate call to call. Chasing individual titles (as the July 8 and August 1 entries implicitly did) will keep finding new instances rather than resolving the underlying cause.

Status: documented, not fixed. This looks more like an architecture question than a prompt-wording one — worth weighing whether it's the same shape of problem Section 5's grounding decision was meant to solve and didn't fully, or a genuinely different mechanism (e.g., `search_books` query construction itself converging on similar candidate pools across different taste inputs). Needs more reruns to characterize before deciding.

---

## 2026-08-02 — Case 5 empty-response incident (single occurrence, not yet investigated)

During the second of tonight's two Prompt v4 reruns, case 5's first API call returned a valid HTTP 200 with `stop_reason: end_turn`, but the final text block was empty — no recommendations, no error. `usage` showed `output_tokens: 314`, of which 312 were `thinking_tokens`: the model spent nearly its entire output allocation on the `thinking` block and returned effectively nothing for the actual response, despite `max_tokens: 4000` leaving plenty of headroom unused. This is not the same root cause as the 2026-07-07 truncation bug (that was `max_tokens: 1500` being exhausted by thinking; here the model stopped well under the 4000 cap on its own).

A same-input retry immediately after produced a clean, normal response (*The Warden*, *Memento Mori*, *Sweet Thursday*). Single occurrence — not reproduced deliberately, not investigated further tonight.

Status: flagged, not investigated. Worth watching for recurrence in future runs; if it happens again, worth capturing the full `thinking` block content to see whether there's a pattern before treating it as a code-level issue.

---

## 2026-08-02 — Case 9 (Say Nothing): factually inaccurate non-obviousness justification, a reliability problem not a taste call

Found while scoring the 2026-08-01 run against the full rubric (docs/quality/results-history.md). Distinct from the broader non-obviousness pattern documented in the entry below — this one isn't a judgment call about where the "obvious" line sits, it's a factual claim in the model's own output that doesn't hold up.

Case 9's top pick, *Say Nothing* (Patrick Radden Keefe), justifies its `nonObvious` field with: "it's well-regarded but often gets overshadowed by flashier true-crime picks." Checked against actual reception: it won the National Book Critics Circle Award for Nonfiction, the Orwell Prize for Political Writing, and the Arthur Ross Gold Medal; it was named to the New York Times's 20 Best Books of the 21st Century and a Kirkus Best Nonfiction Book of the Century; it was a Barack Obama favorite book of the year; and it was adapted into a 2024 FX/Hulu series. It is not overshadowed by anything in this genre — it's one of the most decorated and widely-cited narrative nonfiction titles of the last decade.

This pick also happens to be the single most obvious answer to case 9's brief ("investigative journalism/historical accounts that read like thrillers") under the "first-guess" test described in the entry above — so it fails on non-obviousness twice over. But it's logged here separately because of the specific claim itself: the model asserted something checkably false about a real book's reception in order to justify the pick, rather than just picking something that's arguably too famous. That's a different category of failure than a judgment call about non-obviousness — it's the model fabricating a specific factual claim, apparently under pressure from the Prompt v3 award-bias rule to explain away exactly this kind of fame.

Worth watching for elsewhere: if the award-bias rule is inadvertently teaching the model to write confident-sounding but false disclaimers about a book's reception, that's a bigger reliability concern than the underlying pick-selection bias it was meant to fix.

Status: documented, not yet fixed. Good candidate to check for recurrence in future runs — specifically whether the model fabricates "actually it's less famous than you'd think" claims to satisfy the award-bias rule when the true answer is "yes, this is actually the famous/obvious pick."

---

## 2026-08-02 — Non-obviousness bar clarified: the test is "first-guess answer to the brief," not "won an award"

Scoring the 2026-08-01 run against the full rubric (docs/quality/results-history.md) surfaced weak non-obviousness scores in cases 6, 8, and 10. Worth being precise about the actual failure mode here, since it's easy to over-apply the Prompt v3 fix in the wrong direction: **the bar isn't "avoid decorated or famous books."** A Booker winner or a Hugo/Nebula sweep can still be a genuinely non-obvious pick for a specific brief. The real test is narrower — would a reasonably well-read person already have this exact book on their radar as *the* answer to this exact ask, the kind of thing a quick search or a "best of [genre/mood]" list would surface first? Fame and decoration correlate with that failure mode; they aren't the same thing as it, and a pick shouldn't be downgraded just for being decorated if it still wouldn't be most people's first guess.

Reframing cases 6, 8, and 10 through that lens specifically:

- **Case 6 — still weak, for the correct reason.** *Disgrace* isn't a weak pick because it won the Booker. It's weak because it's arguably the single most commonly-cited answer to "literary fiction, character studies, morally complicated people" that exists — the reflexive answer, prize or no prize.
- **Case 8 — reassess.** Neither *The Garden of Evening Mists* nor *The Yiddish Policemen's Union* is the obvious first-guess answer to "granular sense of place + morally ambiguous characters, genre doesn't matter." Both are decorated (Walter Scott Prize / Man Asian Prize / Booker shortlist for the former; Hugo/Nebula/Locus/Sidewise for the latter), but neither is what most well-read people would name first for this specific brief — a search for "immersive sense of place, moral ambiguity" surfaces things like *The English Patient*, *Blood Meridian*, or *All the Light We Cannot See* long before either of these. Under the first-guess test rather than the was-it-decorated test, this case reads closer to good than weak — worth revisiting if this case is rescored.
- **Case 10 — still weak, but for a specific and different reason than originally scored.** *We Have Always Lived in the Castle* and *The Little Stranger* aren't weak because of an undisclosed Booker shortlist (*Little Stranger*) or because Jackson is famous generally — they're weak because both are genuine staples of exactly the "atmospheric, moody, unsettling-not-horror" list this brief describes. They're the first-guess answer to this specific emoji-coded vibe, not a discovery. *Kit's Wilderness* holds up fine under this test — genuinely off the radar for this brief despite its own award (Printz), because that award sits in a different genre bucket (YA) this specific ask wouldn't surface it from.

Net: cases 6 and 10 hold up as weak under the corrected test; case 8 likely doesn't, and may be worth rescoring on a future pass. Flagging rather than silently changing the already-reviewed scoring table in docs/quality/results-history.md.

Status: documented. Good candidate to fold into a future SYSTEM_PROMPT revision alongside the award-bias rule — the instruction should probably target "is this the reflexive/first-guess answer to the specific brief" rather than naming specific award bodies, since the award-naming approach is exactly what let cases 8 and 10 slip through un-triggered.

---

## 2026-08-01 — Grounding reduced repetition but didn't eliminate it: same pattern, new title

First full eval run (docs/quality/results-history.md, 2026-08-01) since `search_books` was wired into the live recommend call. Checked directly against the three titles named in the 2026-07-08 "repeated picks across structurally distinct inputs" finding below:

- "So Long, See You Tomorrow" (Maxwell) — does not appear anywhere in this 11-case run. Previously recurred in 3 cases (1, 2, 6).
- "Independent People" (Laxness) — does not appear anywhere. Previously recurred in 2 cases (1, 6).
- "Convenience Store Woman" (Murata) — appears once, in case 7b — the same case it recurred in before. Previously recurred in 3 cases (3, 5, 7b).

That's a real reduction, not noise: all three previously-flagged titles either disappeared entirely or dropped from multiple cases down to one. Grounding via `search_books` appears to be doing real work against the narrow-internal-pool problem.

**But the underlying pattern wasn't eliminated — it just resurfaced on a different title.** "Satantango" / "Sátántangó" (László Krasznahorkai) appears in *both* case 3 ("just something good to read" — vague input) and case 8 (granular sense of place + moral ambiguity — texture-match input) in this same run. These are structurally distinct inputs, not near-duplicates of each other, which is exactly the criterion used to rule out a test-design artifact in the original finding below. This is a new instance of the exact failure mode Section 5's grounding architecture was built to fix — not a recurrence of the same three titles, but the same shape of problem: the model still has *some* narrow "go-to" pool it reaches for across varied inputs, grounding just changed which titles are in it.

Status: documented, not yet investigated further. Full 6-dimension rubric scoring for this run is still outstanding (deferred to next session — see docs/progress-log.md, 2026-08-01 entry). Worth watching whether this is a one-off coincidence across 11 cases or a real residual pattern once more cases are scored and more runs accumulate.

---

## 2026-07-08 — Known limitation: prestige/award status treated as "non-obvious"

Observed in the Prompt v2 eval run (docs/quality/results-history.md): across cases 6, 7b, 8, and 9, non-obviousness scored weak specifically because picks were major literary award winners — Disgrace (Booker Prize, contributed to Coetzee's Nobel), Lincoln in the Bardo (Booker Prize, #1 NYT bestseller), The Sympathizer (Pulitzer Prize, 2024 HBO adaptation), and Black Hawk Down (bestseller, major film adaptation).

This is a distinct failure mode from the repeated-titles finding above (same day) — not the model drawing from too small a pool, but the model's working definition of "non-obvious" being too narrow. The system prompt instructs against bestseller/bandwagon picks, and the model appears to interpret that as specifically "not on a commercial bestseller list" — while treating major literary prizes (Booker, Pulitzer, Nobel) as evidence of genuine, uncommon quality rather than as their own, equally well-known form of "safe, expected" recommendation. A prize winner is just as much an institutionally-endorsed, widely-known pick as a bestseller — swapping commercial fame for critical fame still isn't the surprising, personal-friend-recommendation quality the prompt is aiming for.

Distinguishing the fix from the repeated-titles issue matters: a broader external book dataset (the Section 5 grounding question) would likely help reduce repeated titles by giving the model more real candidates to draw from, but would NOT fix this issue on its own — a bigger dataset still contains Booker and Pulitzer winners, so the model could just as easily pull from a larger set of famous-but-prestigious books. This is a definition problem in the prompt's instructions, not a breadth problem in the data.

Likely fix: a targeted SYSTEM_PROMPT addition, addressable now, independent of the Section 5 architecture decision — explicitly instruct the model that major literary awards (Booker, Pulitzer, Nobel, National Book Award, etc.) are not, on their own, evidence of a non-obvious pick. Fame is fame regardless of whether it comes from sales charts or prize committees; a pick should be judged non-obvious based on how surprising and specific it is to the reader's actual stated taste, not on which kind of institution made it famous.

Status: documented, not yet fixed. Good candidate for the next SYSTEM_PROMPT revision — smaller, more targeted change than the Section 5 grounding question, and can be tested independently.

---

## 2026-07-08 — Known limitation: repeated picks across structurally distinct inputs

Observed in the Prompt v2 eval run (docs/quality/results-history.md): several titles recur across multiple, meaningfully different test cases rather than being confined to one:

- "So Long, See You Tomorrow" (Maxwell) — cases 1, 2, 6
- "Convenience Store Woman" (Murata) — cases 3, 5, 7b
- "Independent People" (Laxness) — cases 1, 6

Checked whether this is a test-design artifact (cases worded too similarly) — largely ruled out. Case 6 (hard genre turn-off, morally-complicated-characters framing) shares little surface wording with case 1 (mood/texture framing) or case 2 (explicit anti-mainstream framing), yet converges on the same titles. This suggests the model has a fairly small internal "quiet literary fiction" answer-pool it reaches for across varied inputs, not just near-identical ones.

This is a soft version of the "variety across sessions" failure mode — not the strict case (same input, re-run, same output), but a related risk: a real user population would likely see the same handful of titles resurface across different taste profiles that all land in adjacent territory.

Likely fix: not prompt wording (already tried removing named calibration examples in Prompt v2 — didn't eliminate this). This points toward the still-open architecture question in spec.md Section 5 — grounding recommendations against a broader external book dataset rather than relying solely on the model's own trained knowledge, which appears to default to a limited familiar set for any "quiet/literary/character-driven" request regardless of specific framing.

Status: documented, not yet fixed. Revisit once retrieval/grounding is decided.
