# Judge bake-off plan: can a changed judge read this reader's taste?

> **Status:** Frozen · Written and approved by Grim on Dec 12, 2026, **before any of these versions was run** (follows D3b, decision 3.22, and the Dec 10 diagnosis). Rules, wording and pass marks don't change after the first run; a change needs a new dated section and counts as a new test.

**Why:** D3b found the judge no more accurate with the right reader's profile than a stranger's (58% vs 59%). The diagnosis (eval log, Dec 10) found it does read the profile and doesn't chase popularity, but grades by surface resemblance, generously, on a coarse scale: a third of pairs tie, mostly at "good".

## The three versions
Each changes **one thing** from today's judge; everything else (the model, the profile brief, the catalog facts each book shows) stays identical, so a difference has one cause.

- **A. Today's judge** (control): unchanged.
- **B. Sharper grades and dislikes** (changes the instructions). Today's instructions, plus this text, frozen here:

  > Relevance, more precisely (these definitions sharpen the four grades):
  > - excellent: one of the few books a strong readers' advisor would hand THIS reader first, ahead of most good alternatives of its kind.
  > - good: a strong, specific fit for this reader, a book they would likely rate highly; not merely the right genre or similar to a book they liked.
  > - weak: plausible on the surface (the right genre, a similar premise) but with a real reason this reader may not enjoy it.
  > - fail: a poor fit, or it breaks a hard rule.
  > Being in the same genre as, or "in the tradition of", a book the reader loved is not enough for good on its own: most books in a reader's favourite genre are not ones they will love.
  > Before grading relevance, look at what the reader liked less (books they disliked or rated low, and anything they asked to avoid): what do those have in common, and how do they differ from what they loved? Weigh each pick against both sides; a pick that shares the traits of their dislikes is weak at best.

- **C. Pairwise** (changes the answer format). For each loved/disliked pair the judge sees the same profile and the same facts for both books, and answers, frozen here:

  > Which of these two books would this reader enjoy more? Judge fit for THIS reader, the way a strong readers' advisor would: mood and what they asked for matter most; a famous book that genuinely fits can win. Judge only from the reader's brief and the catalog facts; you must choose one.

  - **Both orders:** every pair is asked twice, books swapped, because AI judges tend to favour whichever option comes first.
  - **Scoring:** both answers pick the loved book = 1; both pick the disliked book = 0; the two orders disagree = ½ (a contradiction, counted, never dropped). No "can't decide" option.
  - **Reported:** how often the two orders disagree (its consistency).

## Stage 1: screen (practice set)
- **Readers:** D3b's 30 test readers (already studied in the diagnosis, so they're the practice set), 3 pairs each; the wrong-reader check on the same 15 readers as D3b. Version A's answers there are already saved (free).
- **A version advances to stage 2 if all three hold:**
  1. right reader beats wrong reader by **at least 5 points**;
  2. ties (for C, contradictions) **under 15%** of pairs;
  3. right-reader accuracy no more than **5 points below** today's judge on the same pairs (62%).
- **None advances:** stop; record the result; the judge's limitation stays documented (eval log, decision 3.22) and the next step is a new plan.
- **Both advance:** the one with the larger right-vs-wrong gap goes to stage 2 (ties on that go to the one with fewer ties).

## Stage 2: confirm (fresh readers)
- **Readers:** the 30 reserve readers (never studied), with **every** loved/disliked pair each has, up to 6 per reader, and the wrong-reader check on **all 30**. Versions A and the stage 1 winner both run, the same day, on the same pairs.
- **The winner is confirmed if all hold:**
  1. right reader beats wrong reader with its **95% range above zero** (paired, per reader, as in D3b);
  2. right-reader accuracy **at least 60%** with its 95% range above 50%;
  3. ties (or contradictions) **under 15%**.
- **Reported, not pass/fail:** the fair crowd baseline (each reader's own rating removed from the Goodreads average), a reference line, not a bar (Grim, Dec 10); version A's numbers beside the winner's; lesser-known vs well-known pairs.

## Then
- **Confirmed:** a PR makes the winner the judge, with a decision entry. If it's C, pairwise judging is used where results are **compared** (stage 8's head-to-head) and the scorecard keeps graded scores for pass/fail checks; how the scorecard reports relevance is decided in that PR. The winner is rechecked on D3a's planted picks before it's trusted, then D3c runs on it.
- **Not confirmed:** record it; keep today's judge with its documented limitation.

## Cost
No estimate drives the design (Grim, Dec 12). Every run is capped with `MAX_USD` as a safety net, after a 3-reader smoke test measures the real cost.

## Limits
One genre (mystery/thriller/crime), 2017 Goodreads data, profiles that are lists of titles (one of our real doorways, "books you loved"); 30 readers per stage. The friend test stays the final human check.

## Amendments before the first run (Dec 12, approved by Grim; nothing had been run)

The Eval methods review found four weaknesses. No version had run, so these change the plan before its first use:
1. **A less noisy screen.** On 15 readers the right-vs-wrong gap is mostly luck: a version with no real gain passes about 1 time in 4, and a genuinely better one fails about 1 time in 4. So in stage 1, B and C get the wrong-reader check on **all 30** practice readers. A's isn't needed for any screen check: it keeps D3b's 15, which are remembered and free. **If both B and C advance, both go to stage 2.**
2. **Stage 2 compares against today's judge.** A version is confirmed only if, besides the original marks, its right-reader accuracy is **no more than 5 points below A's on the same pairs**. If A **also** passes the personalization mark (its right-vs-wrong range above zero), D3b's miss may have been noise: that's recorded, and replacing A becomes Grim's call, not automatic.
3. **C's contradictions aren't held to the tie bar.** The 15% bar was set against the coarse scale, which pairwise judging removes by design. A contradiction measures order bias or a genuinely close pair, and it already scores ½, which lowers C's accuracy and personalization. So for C, the contradiction rate and its position bias (how often the book shown first wins; 50% = none) are **reported, not pass marks**.
4. **Honest wording and limits.** C changes the answer format **and the prompt that goes with it** (one focused question, without today's nine-field grading form), so a C win means "this focused pairwise question works", not "pairwise alone". B bundles two changes (sharper definitions and the dislikes step) and was written after studying the practice readers, which tilts the screen toward B; stage 2 corrects that. With 30 readers, stage 2 can only confirm a true gain of about 8–9 points or more.

