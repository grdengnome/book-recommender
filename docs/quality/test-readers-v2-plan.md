# Test readers v2 plan

> Status: Frozen once Grim merges it (Dec 2026), before any reader is written. The bar and the rules below don't change after drafting starts. A change needs a new dated section at the end.

## Purpose

Stage 8 compares the new book-index engine with today's engine. It needs about 60 readers the engine has never been tuned on, every pick graded twice (decision 3.26). This plan says how those readers are made, how we know the set is good, and how they stay unseen.

It doesn't run stage 8, grade anything, or build the app's question flow.

## Decisions already made (Grim, Dec 13–14)

1. About 60 new held-out readers. The 21 existing readers become the tuning set.
2. Each reader is stored in three layers, so the set survives changes to the questions.
3. Claude sees held-out results only as totals and slices, never reader by reader.
4. The pilot checks mechanics only. No grades.
5. Readers are drafted with varied personas and models, so they don't share one voice.
6. Every reader is tagged, so results can be read by doorway and by difficulty.
7. Grim doesn't write readers.
8. Time budget: 2 sessions for this plan, the build and the pilot. If it runs over, cut scope rather than extend.

## The set

60 readers, spread on purpose rather than at random.

By doorway, following the mix of real requests (Oct 22 audit):
- 15 loved (4 of them a show, film or game rather than a book)
- 13 ingredient
- 13 feeling
- 11 moment
- 8 surprise

Across the set:
- Each hard rule (category, audience, length, avoid) appears in at least 6 readers. At least 4 readers have two hard rules at once.
- Every mood intensity from 1 to 5 appears at least 4 times.
- Familiar, neutral and surprising each appear at least 10 times.

About 45 readers are ordinary: the kind of person likely to try the app. About 15 are hard cases, at least 2 of each:
- vague or nearly empty answers
- tastes that pull against each other
- misspellings and casual typing
- a typed answer that tries to give the engine instructions
- a non-English or accented title
- a very narrow request that is still possible to meet

Each reader gets two tags: its doorway and "ordinary" or "hard".

## How each reader is stored

Layer 1, who they are. A short card in plain words: what this person wants to read right now, and what they won't read. It never changes. The scoring checks (hard rules, strong and weighed wishes) come from this card.

Layer 2, their answers. What they'd tap or type, each answer tied to the question it answers, the slot that question fills, and the question-flow version (the v2 draft as of this plan).

Layer 3, the profile. The taste profile the engine reads, derived from the answers.

When the questions change:
- A reworded question keeps its answer.
- A removed question drops its answer.
- A new question gets an answer written from the card, and blind-checked like any new reader.

When the app's real answers-to-profile step exists, layer 3 is rebuilt by it, and these readers become a test of that step too.

## How readers are written

1. Fill the coverage grid first, one cell per reader, so nothing is missed or doubled.
2. Drafting agents write the cards and answers, with varied personas and at least two different models. They work from the audit's patterns (how people phrase things, how often they're vague), never from the engine's past results.
3. A second agent sees only the answers and writes its own profile, blind. Where it disagrees with ours, the answers are unclear or the profile is wrong, and we fix whichever it is.
4. Three flawed readers are planted, to prove the checks work: one whose profile contradicts its answers, one disguised copy of a tuning reader, and one with a hard rule missing from its checks. They are removed once caught.
5. A pilot of 10 first (2 per doorway). Then the other 50.

Drafting runs as agents inside our sessions, so it costs nothing from the eval budget.

## How we know the set is good

All of these must hold before the set is frozen:
1. Every grid cell above is filled.
2. Every profile passes the existing format check and turns into a brief.
3. The blind reading matches ours exactly on every hard rule and the doorway, and on at least 3 in 4 of the other filled slots across the set. A reader below 3 in 4 on its own is rewritten.
4. No near-copies, within the set or of the 21 tuning readers, by an automated similarity check.
5. All three planted flaws are caught.
6. A wording-variety check shows the readers don't share one voice: no phrase of four or more words repeats across more than 3 readers, other than the questions themselves.
7. Every reader passes the pilot's mechanical checks below.

If the drafts fall short, we fix the drafts, not this list.

## Keeping them sealed (sweep finding S1)

- The held-out readers live in their own set file, marked held-out. The 21 existing readers are marked tuning.
- The eval tools refuse a held-out set unless it's a full decision run (stage 8, a gate, or a checkpoint run). Smoke and quick runs use tuning readers only.
- The tool that lists a reader's failures refuses held-out sets.
- Every held-out run is logged: date, purpose, cost.
- Reports on held-out runs show totals, slices by tag, and the better/worse/same counts. A slice with fewer than 5 readers is folded into a larger one, so it can't point to one person.
- A test fails the build if a reader is in both sets, if a tool reads held-out readers outside a decision run, or if a held-out reader is a near-copy of a tuning reader.
- The mood list and any other tuning work use tuning readers only. The index design is updated to say so.

## Pilot

The first 10 readers run once through today's engine. Only mechanics are checked: the profile is valid, the brief renders, the engine returns three picks or a correct clean error, and each hard rule leaves enough books to choose from. No judge, no grades, no reading of the picks. Expected cost under $1, run in Grim's Codespace with a spending cap.

A failed check means the reader is fixed. The engine is never changed because of a held-out reader.

## Cost

- Drafting and checks: no eval spend.
- Pilot: under $1.
- Stage 8 itself is planned separately, with the cost levers already agreed (stop early, discounted bulk grading, grade plain Claude once, reuse cached grades).

## Limits

- These are made-up readers. They are the best stand-in we have until the friend test, which stays the real check. Friend-test misses become new readers later.
- Layer 3 is our own derivation until the app's answers-to-profile step is built.
- Answers rewritten after a question change can drift from the card. The blind check catches most of this, not all.
- Claude drafts the readers and also works on the engine. The seal makes peeking visible and blocks it in the tools, but it relies on Claude keeping to the totals-only rule.

## Not in this plan

Running stage 8. Grading the readers. Building the app's question flow or its answers-to-profile step. Changing the 21 tuning readers, apart from marking them tuning.
