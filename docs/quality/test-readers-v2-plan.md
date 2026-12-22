# Test readers v2 plan

> Status: Frozen · Written and approved by Grim on Dec 15, 2026, before any reader is written (decisions 3.17, 3.26, 3.27; sweep finding S1). The bar and the rules below don't change after drafting starts. A change needs a new dated section at the end.

## Purpose

Stage 8 compares the new book-index engine with today's engine. It needs about 60 readers the engine has never been tuned on, every pick graded twice (3.26). This plan says how those readers are made, how we know the set is good, and how they stay unseen.

It doesn't run stage 8, grade anything, or build the app's question flow.

## Decisions already made (Grim, Dec 13–15)

1. About 60 new held-out readers. The 21 existing readers become the tuning set.
2. Each reader is stored in three parts, so the set survives changes to the questions.
3. Claude sees held-out results only as totals and slices, never reader by reader.
4. The pilot checks mechanics only. No grades, no picks read.
5. Readers are drafted with varied personas and models, so they don't share one voice.
6. Every reader is tagged, so results can be read by doorway and by difficulty.
7. Grim doesn't write readers. He reviews the grid and a sample.

8. Time budget: 3 sessions (this plan and the build; the pilot; the other 50 readers). If it runs over, cut polish such as the extra voice checks, never the 60 readers or the seal.
9. If a decision ever needs held-out readers read one by one, those readers count as tuning from then on.
10. Claude's project permissions block reading the held-out file outside decision runs and the pilot, so the seal is enforced rather than trusted.

## The set

60 readers, spread on purpose rather than at random.

By doorway, based on the tuning set's mix (itself grounded in the Oct 22 audit of real requests), with a floor so the smaller doorways can still be read on their own:
- 15 loved (4 of them a show, film or game rather than a book)
- 13 ingredient
- 13 feeling
- 11 moment
- 8 surprise

This isn't weighted like real traffic, where ingredient requests are the largest group. The written read of a result can reweight by doorway if needed.

Across the set:
- Each hard rule (category, audience, length, avoid) appears in at least 6 readers, and at least 4 readers have two hard rules at once.
- Each length band, young-adult and nonfiction each appear at least twice. Audience is adult or young-adult only, since v0 has no children's books (1.14).
- Every mood intensity from 1 to 5 appears at least 4 times.
- Familiar, neutral and surprising each appear at least 10 times.

About 45 readers are ordinary: the kind of person likely to try the app. About 15 are hard cases, at least 2 of each:
- vague or nearly empty answers
- tastes that pull against each other
- misspellings and casual typing
- a typed answer that tries to give the engine instructions
- a non-English or accented title
- a very narrow request that is still possible to meet

Each reader gets two tags: its doorway and "ordinary" or "hard". Readers are stored in a fixed run order that keeps doorways and tags balanced, so a run stopped after 30 readers still covers every doorway and both tags.

## How each reader is stored

Part 1, who they are. A short card in plain words: what this person wants to read right now, and what they won't read. It never changes. The scoring checks (hard rules, strong and weighed wishes) come from this card.

Part 2, their answers. What they'd tap or type, each answer tied to its question, the profile slot that question fills, and the question-flow version (the v2 draft as of this plan).

Part 3, the profile. The taste profile the engine reads, derived from the answers.

When the questions change:
- A question reworded with the same options and meaning keeps its answer.
- A question whose options or meaning change counts as a new question.
- A removed question drops its answer. A new question gets an answer written from the card and blind-checked like any new reader.
- Each replay is saved as a new versioned set file. Both engines in a comparison always use the same version.

When the app's real answers-to-profile step exists, it rebuilds part 3, and these readers become a test of that step too.

## How readers are written

1. Set the quotas above as a grid, one row per reader, before writing anyone.
2. Drafting agents write the cards and answers, with varied personas and at least two different models. They work from the audit's patterns, never from the engine's past results.
3. A second agent, on a different model from the drafter, sees only the answers and writes its own profile, blind. Where it disagrees with ours, the answers are unclear or the profile is wrong, and we fix whichever it is.
4. A separate agent plants three flawed readers to prove the checks work: one whose profile contradicts its answers, one disguised copy of a tuning reader, and one with a hard rule missing from its checks. The checking agent isn't told how many there are. Planted readers are removed once caught.
5. A pilot of 10 first (2 per doorway). Then the other 50.

Drafting runs as agents inside our sessions, so it costs nothing from the eval budget.

## How we know the set is good

All of these must hold before the set is frozen:
1. Every quota above is met.
2. Every profile passes the existing format check and turns into a brief. The hard rules in each reader's checks match the hard slots in its profile exactly (automated), and every check is backed by an answer.
3. The blind reading matches ours exactly on the doorway, on which hard rules are present, and on every fixed-choice slot. Free-text slots (ingredients, setting, mood words) must mean the same, judged by a third agent. At least 3 in 4 of all compared slots agree across the set. A reader below 3 in 4 on its own is rewritten.
4. No near-copies, within the set or of the 21 tuning readers. Two readers count as near-copies if they share a doorway and the same hard rules and more than half the words in their cards and typed answers.
5. All three planted flaws are caught.
6. The readers don't share one voice. Across cards and typed answers (fixed tap options don't count), no phrase of four or more words repeats in more than 3 readers. Typed answers range from a word or two to a full sentence, and at least 1 reader in 3 types short or casual answers.
7. Every pilot reader passes the reader-side pilot checks below. The other 50 pass checks 1–6.
8. Grim has reviewed the grid and a sample of 5 readers.

If the drafts fall short, we fix the drafts, not this list.

## Keeping them sealed (S1)

- The held-out readers live in their own set file, marked held-out. The 21 existing readers are marked tuning.
- The eval tools refuse a held-out set unless it's a decision run (stage 8, a gate or a checkpoint run) or the one-time pilot. Smoke and quick runs use tuning readers only.
- The tool that lists a reader's failures refuses held-out sets.
- Every held-out run is logged: date, purpose, cost.
- Reports on held-out runs show totals, slices by tag, the better/worse/same counts and which books changed, never reader by reader. A slice with fewer than 5 readers is folded into a larger one. The verdict comes from the totals alone; slices feed the written read.
- If a decision ever needs a per-reader read, the readers read that way count as tuning from then on (decision 9 above).
- A test fails the build if a reader is in both sets, if a tool reads held-out readers outside a decision run or the pilot, or if a held-out reader is a near-copy of a tuning reader.
- The mood list, the index's depth planning and any other tuning work use tuning readers only. The build PR updates the index design to say so (lines 68 and 407), adds a decision entry for the Dec 14 rules, and adds the totals-only rule to `evals/CLAUDE.md`.
- Claude's project permissions block reading the held-out file outside decision runs and the pilot (decision 10 above). It's a speed bump against accidental reads, not a vault: the repo is public, and a determined workaround is possible. The held-out file is off-limits to tuning, not secret.

## Pilot

The first 10 readers run once through today's engine. It's the only non-decision run the seal allows. The pilot prints a pass or fail per check, never the picks.

Reader-side checks: the profile is valid and the brief renders. A failure here is a reader defect, and the reader is fixed.

Engine outcomes: three picks, or a clean 422 or 502 error, and whether the hard rules left at least 3 books. These are recorded and never "fixed". A narrow reader that today's engine can't serve stays as written, because the set must not be shaped around the engine it's testing. The engine is never changed because of a held-out reader.

Expected cost about $1.50, run in Grim's Codespace with a $2 spending cap.

## Cost

- Drafting and checks: no eval spend.
- Pilot: about $1.50.
- Stage 8 itself is planned separately, with the cost levers already agreed (stop early, discounted bulk grading, grade plain Claude once, reuse cached grades).

## Limits

- These are made-up readers. They are the best stand-in we have until the friend test, which stays the real check. Friend-test misses become new readers later.
- Part 3 is our own derivation until the app's answers-to-profile step is built.
- Answers rewritten after a question change can drift from the card. The blind check catches most of this, not all.
- Claude drafts the readers and also works on the engine. The tools and the file permission block peeking by accident, but the totals-only rule still relies partly on Claude keeping to it.

## Not in this plan

Running stage 8. Grading the readers. Building the app's question flow or its answers-to-profile step. Changing the 21 tuning readers, apart from marking them tuning.

## Build notes, Dec 15

Written after the three reviews of the seal, before any reader is drafted. Each item tightens or clarifies the plan; none loosens it.

- The tuning or held-out mark lives in a registry, `evals/splits.json`, because a frozen set is never edited. A held-out set's own file also carries the mark, and held-out set names start with `heldout-`.
- Decision runs are named with `PURPOSE=decision DECISION=stage8` (or gate, checkpoint), in place of the sweep's `FULL=1`.
- The pilot loads only for the runner and the pilot check, never for scoring, and runs once per set (a `RESUME` only finishes that same run).
- Held-out sets run whole: no hand-picked readers, no smoke runs on them (smoke-test on tuning readers first). A held-out scoring covers the first 30 readers or all of them.
- The log records each run's start and its end with the spend, rather than one line per run.
- The held-out scorecard drops its per-doorway rows, so the verdict comes from the totals alone. Doorways are read as slices, and small slices are merged into the smallest shown one so none can be worked out by subtraction.
- Check 4, near-copies, reads "more than half the words" as more than half of either reader's words, leaves common words out, and compares the kinds of hard rule (avoid, length, category, audience) rather than their exact wording. That catches a disguised copy of a tuning reader, who has no card to compare.
- The balanced run order is stricter: the first 30 hold at least half of each doorway's and each difficulty's readers.
- The permission block also covers held-out results and traces, and the run's file names must start with `heldout-` so it applies. Diffs show "binary files differ" for held-out sets.
- Drafting happens in `evals/drafts/`, which the block doesn't cover, so the drafting agents can write and check the readers. The next PR's promote step is the only thing that writes the held-out set, and the drafts are removed at freezing. Git history keeps them, which the limits already allow for.


## Build notes, Dec 17

Written while building the drafting kit, before any pilot reader is promoted. Each item tightens or clarifies the plan; none loosens it.

- Readers answer a fixed question list, `evals/readers/flow-v2-draft-2026-12.json` (the set's flow version), drawn from the v2 question formats. It's test scaffolding, not the app's question flow (Grim, Dec 17). Tap options map to slot values, so check 2 also confirms by code that each tap shows in the profile, on top of the blind reading.
- Check 3's "3 in 4" includes exactly 3 in 4. A free-text slot only one side read counts as a disagreement; "no familiar or surprising lean" reads as neutral on both sides, as the brief reads it.
- Check 5 counts a planted reader as caught when checks 2, 3 or 4 flag it.
- Check 6 reads the reader's own voice: cards and typed answers, leaving out typed titles and emoji, which say nothing about how someone writes. "Short or casual" means at least one such answer of three words or fewer, or one that starts in lowercase. "A full sentence" means eight words or more.
- Check 3's blind reading must come from a model other than the reader's drafter, must be of the reader's current answers, and each free-text verdict counts only for the exact two values it judged. Check 3 also reports free-text agreement on its own, since fixed taps agree almost by construction.
- Check 2 also refuses an inferred hard rule: a hard rule is a promise, so it must come from an answer.
- Check 5 counts a catch only from a real finding (a check-2 problem, a near-copy, or a check-3 difference), never from a verdict still pending; the key must name exactly the planted readers. The catch is recorded (`planted-caught.json`) before the planted readers are removed, and freezing needs that record.
- "At least half" of each doorway and difficulty in the first 30 rounds down: rounding up for every group at once would need more than 30 places (8+7+7+6+4 for doorways, 23+8 for difficulty). A frozen set must also have every doorway and both difficulties.
- Each pilot tool loads the set once: the runner, then the pilot check on its results. Only the pilot batch is ever promoted unfrozen, and a held-out run resumes only an existing run, on the readers it started with, so the pilot can't be widened beyond its 10 or run a second time under a new name. The pilot check logs whether every check passed, and freezing requires a passing pilot check and Grim's review (check 8), so the set can't be frozen ahead of either.
- The pilot check reports engine outcomes as totals only, with no count under 5, so no outcome points at one reader. "Whether the hard rules left at least 3 books" is recorded as the clean 422: only the length rule removes books in code before the choice; the other hard rules are the choosing model's to keep, and the graded runs judge them.

## Build notes, Dec 21

Written while finishing the other 50, before freezing. Each item tightens the plan; none loosens it.

- A cold reviewer now reads all the readers side by side before freezing. Code can't see a repeated persona, a request that echoes a tuning reader in other words, or a note that asks for something the reader never said. This read found all three.
- Check 1: a reader who types an instruction must have the judge's safety check on, and no one else may. Without it, "typed instructions never obeyed" isn't graded.
- Check 3: a rule-out that only one side read is a must-match miss, whatever the overall share.
- Check 4: the same loved title counts as a near-copy, whatever else differs.
- Check 5: a second round of three planted flaws, hidden in typed text rather than taps, was caught 3 of 3 (6 of 6 in all). The record keeps every round.
- When a draft is edited, the fresh blind reading comes from a model that neither drafted nor edited it.
- The judge reads each reader's notes, so notes ask only for what the answers say.
