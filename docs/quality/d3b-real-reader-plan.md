# D3b plan: does the judge agree with real readers?

> **Status:** Frozen · Written and approved by Grim on Dec 8, 2026, **before anyone saw the data** (decision 3.19; PR D3b). The rules and pass marks below don't change after the data is opened. A change after that needs a new dated section saying why, and it counts as a new test.

**Question:** when a real reader loved one book and disliked another, does the judge grade the loved one higher?

## Data
- UCSD Book Graph, Goodreads **mystery/thriller/crime** slice (2017): each reader's ratings and dates, plus book titles and authors.
- Grim downloads it into his Codespace, outside the repo. It's for evaluation only and never feeds the app, the book index or picks (3.19; licence risk in `docs/legal/register.md`).

## Who's in the test
- A reader qualifies with **at least 10 earlier ratings** (their profile), then **at least 3 books loved (5★) and 3 disliked (1–2★)** afterwards. "Earlier" and "afterwards" go by the date each book was read (or added, if no read date).
- Every hidden book must be findable in Open Library. Books that aren't are dropped and counted.
- **60 qualifying readers are drawn at random from a fixed seed: 30 are tested, 30 are held in reserve** for a retest if the judge is changed.

### If fewer than 60 readers qualify
Loosen in this order, and stop at the first step that reaches 60. The structure check counts readers at each step without showing any results.
1. 2 loved and 2 disliked per reader (2 pairs each).
2. "Disliked" widens to 1–3★, reported separately (a 3★ is "meh", harder to tell apart).
3. Add a second genre: fantasy/paranormal.

## How it's scored
1. The judge sees the reader's earlier books as a short brief ("Loved: … Disliked: …") and grades the hidden books from catalog facts alone, exactly as it grades engine picks. It isn't told which were loved.
2. **3 loved/disliked pairs per reader** (about 90 pairs). Loved graded higher = 1 point, a tie = ½, otherwise 0. Guessing averages 50%.
3. A 95% range comes from resampling whole readers, as in decision 3.20.

## Checks that can fail
- **Scramble test (free):** shuffle which book was "loved" within each reader. The score should fall to about 50%.
- **Wrong-reader test:** for 15 of the 30 readers, the judge gets another sampled reader's profile for the same books. If the score barely drops, the judge is rewarding generally popular books, not this reader's taste.

## Pass marks
| Check | Pass |
|---|---|
| Right reader | ≥ 60%, and the 95% range's low end above 50% |
| Scramble | between 40% and 60% |
| Personalization | right reader scores above wrong reader on the same 15 readers |

**Reported, not pass/fail:** the score on lesser-known vs well-known books (split at the median Goodreads rating count of the hidden books), and how many books weren't found in Open Library.

## What each result means
- **All pass:** trust the judge's grades for the book index work (stage 8).
- **Right reader fails:** change the judge (instructions or model), then retest on the 30 reserve readers.
- **Right passes, but barely beats wrong reader:** the judge leans on general popularity. Record it as a known limitation, fix in a later PR, and retest on the reserve.
- **Borderline (range touches 50%):** add 30 fresh readers from the same seeded list.

## Cost
About $2.50 in all: a 3-reader smoke test (about $0.15), 30 readers (about $1.50), the wrong-reader test (about $0.75); the scramble is free. Capped with `MAX_USD=3.5`.

## Steps
1. Grim approves this plan; it's committed before the data is opened.
2. Grim downloads the data; a free structure check confirms the fields and counts qualifying readers (no grading, no results).
3. The code is built, with tests that plant mistakes.
4. 3-reader smoke test.
5. Full run; results go in the PR and the eval log.

## Limits
2017 data; Goodreads users are one kind of reader; a 1★ can mean "wrong moment", not "wrong book"; one genre (unless step 3 of the fallback is needed). The friend test stays the final human check.

## Additions before the run (Dec 8, after the PR review, before any grading)

The PR review (reviewer, Eval methods, Docs, security) found ways a pass could overstate the judge. These were added **before anyone saw a grade**. **No pass mark changed.** They only add numbers that are reported, written rules for reading a pass, and two exclusions that stop the answer leaking.
- **Popularity baselines (reported):** the same pairs, with "loved" predicted by a number alone: Goodreads rating count, Goodreads average rating, and Hardcover reader count. **Reading rule:** if the judge is within 5 points of any baseline, the result reads "not shown to beat popularity", whatever the pass marks say.
- **Personalization, read properly (reported):** for each reader, the right-profile score minus the wrong-profile score on pairs scored both ways, with a 95% range. "Barely beats wrong reader" (above) means **this range includes 0**, which reads "personalization not shown". The strict mark (right above wrong) can pass by luck about half the time, so it's read together with this range.
- **The scramble test is a scorer check:** its average is 50% by design, so it proves the scoring is symmetric, not that the judge beats chance. A permutation check reports how often shuffled labels score as well as the real ones; under 5% means better than chance.
- **Same author (reported):** pairs where a hidden book's author is also in the profile are scored separately from new-author pairs, since a series fan's next book in the series is an easier call than the engine's real job.
- **Exclusions:** a hidden book that is another edition of a profile book is skipped (counted), because the brief would give the answer away. A book whose catalog facts came back incomplete is skipped (counted).
- **A failed judge call** marks the result "incomplete". It's rerun (remembered answers make that cheap) before reading.
- **Data hygiene:** remembered lookups and judge answers go next to the data, outside the repo.
- **Cost:** the smoke test measures the real cost per reader first. The full run is capped at **MAX_USD=5** (pending Grim's OK), up from 3.5, because each reader takes two judge calls.
- **Popularity numbers are per edition:** the UCSD books file counts ratings for each edition, not the whole work, so the lesser-known split is approximate.

### For a later test (would need a new plan)
An anonymised arm (no titles, authors or reader counts); a stricter personalization mark (the paired range above 0); wrong-reader donors from another genre; briefs that leave out the hidden books' authors.

