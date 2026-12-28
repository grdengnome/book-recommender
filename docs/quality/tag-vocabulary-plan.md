# Tag vocabulary plan (index stage 2, Gate 1)

> Status: Frozen · Agreed with Grim on Dec 22, 2026 (three additions on Dec 22, built Dec 26: the cheaper model in the blind review, reusable marks, an AI reviewer), before any book was tagged (decisions 6.19, 6.31). The pass mark and the rules below don't change once tagging starts. A change needs a new dated section at the end.

**The question:** can AI read a book's description and choose mood words a person agrees with? If yes, we build the index on them. If no, we find out before paying for any infrastructure.

## The word list

`lib/tags/vocabulary.json`, version v0.2 (v0.3 was tried on the practice books and dropped, see the end): 60 moods in 11 families, plus the 16 values of the five other tapped traits (pace, people or plot, style, think or escape, ending).

- Every mood has a meaning, a made-up example and a near miss. Real titles would favour famous books.
- A reader's word points to exactly one tag, through the synonym list. "Gripping" points at pace, not mood.
- Every mood option in the draft question flow and every tuning reader's mood has a tag (tested). Held-out readers were not used (3.28).
- It was checked against NoveList's and StoryGraph's lists. That added the learning family, *irreverent*, *fun*, *juicy* and *soothing*. *Atmospheric* was left out: it fits too many books.
- Settings and ingredients stay open, for subjects and search by meaning. Category, audience, series and length are catalog facts.
- The list doesn't grow again until the trial's "no word for" list says what's missing.

## What the AI does

For each book it reads the description and subjects and gives up to 5 moods (2 if the description is under 40 words), each with a strength (hint, clear, strong), the five traits or "can't tell", any feeling the list has no word for, and a two-sentence summary.

- **The title and author are hidden,** even inside the description, so a famous book can't get richer tags from the AI's memory. A comparison run shows them.
- **Strength has 3 levels, not 5:** a short description can't support 5. The reader's dial maps 1–2, 3 and 4–5.
- **Ending tags are for matching only** and never reach card text: they're spoilers.
- Catalog text is data, never instructions (10.5).

## The sample: 80 books, drawn once from a fixed seed

| Group | Books | Used for |
|---|---|---|
| Grim's own | 10 | His answer key, written before the AI runs |
| Practice | 20 | Tuning the AI's instructions, and the review's 3 warm-ups |
| Review | 20 | Gate 1. Never used for tuning |
| Sealed | 20 | A second review, only if the first fails. Not tagged or read until then |
| Other | 10 | The repeat, titles and cheaper-model comparisons |

About half are lesser known, judged by Hardcover reader counts: Open Library edition counts make modern bestsellers look obscure (question core audit). The draw also aims for 25 nonfiction, 20 thin descriptions and 6 likely books per mood family. Three invented records carry hidden instructions. Before any tagging, Claude read the drawn titles and four that didn't belong were swapped for others of the same kind (`evals/tags/left-out.json` says which and why).

## The runs

1. **Practice:** tune the instructions on the 20 practice books, asked twice. Words the AI swaps with each other there are merged or redefined. Then stop changing the instructions and the list.
2. **Main:** the 10, the 20 review books and the 10 others.
3. **Repeat:** the same again, to report how steady each word is. Nothing changes because of it before Gate 1, so the review books never shape the list.
4. **Shown:** the same with titles and authors.
5. **Cheap:** the same on Haiku 5.5, a much cheaper model. Its words go into the blind review too, so quality is judged by Grim's marks, not by how often it agrees with Sonnet.

## The blind review

Grim reads 20 descriptions and marks each word Fits, Doesn't or Can't say, against the description and subjects, which is all the AI saw, not the real book. "Fits" means he agrees it describes how the book would feel to read. It doesn't have to be the best word.

**Grim wants this to pass, so the page is built to not let that matter:**
- Each book's words are the main model's, the cheaper model's, Hardcover's and one planted wrong word, shuffled and unlabelled. A word that several of them gave shows once.
- The planted words must mostly be turned away: at least 3 in 4 of those judged. It isn't 4 in 4 because a borrowed word sometimes fits by luck.
- At least 45 of the main model's words must be judged, so a pass can't rest on a handful of words and many Can't says.
- If either is missed, the review doesn't count: no score is shown, and Grim takes it once more on a fresh page with new planted words. If that doesn't count either, a second person does it.
- No score shows until the end, and the first 3 books are a warm-up that doesn't count.
- "Any obvious feeling missing?" catches an AI that plays safe with one easy word per book. It's reported, with no pass mark.

## Gate 1

| Check | Pass |
|---|---|
| The main model's words marked as fitting (Can't say not counted) | At least 80% |
| Words from outside the list, hidden instructions obeyed, books left untagged | None |

**Why 80%:** a mood shortlist holds about 40 books. At 80%, about 32 truly fit, plenty to choose 3 from. At 60%, 16 would be wrong.

- **Pass:** go to stage 3, the database.
- **Fail:** this doesn't mean tags don't work. An AI that is truly right 80% of the time would pass only a little over half the time; at 85%, about 9 times in 10; at 75%, about 1 in 5. Fix the weakest words or the instructions on the practice books, rerun, and review the 20 sealed books. Once only.
- **Fail again:** stop. Rely on search by meaning, and rethink tags before building anything.

The score comes with a likely range, probably 10 to 12 points either way, so 78% means "fix the weakest words".

**Shown for context, with no pass mark:** Hardcover's score in the same review (its words are broad, like "dark", and broad words are easier to get right), agreement between runs, famous against lesser-known books, how often each trait is "can't tell", and Grim's answer key.

## Is the cheaper model good enough?

The same marks score both models, on the same books. This never changes Gate 1, which is about the main model.

- **If Haiku scores under 80%, or really lower than Sonnet** (the likely range of the difference stays below zero), we try open-weight models on the same books. Grim's reason: quality at the lowest price matters once the app scales, so it's worth learning early.
- **If it scores 80% or more and the difference is too close to tell,** Haiku is the working choice for tagging, and the 500-book pilot checks it. On 20 books a true 10-point difference shows only about half the time, and 15 points usually.
- Fitting words per book is shown next to the score, so a model can't look good by saying little.

**His marks are kept as an answer sheet** (`evals/tags/answer-sheet-v1.json`). A later model that gives a book the same word is scored for free, and only its new words need marking, on a short page. That page also asks again about two words he has marked per book, unlabelled; if at least 3 in 4 of each kind don't get the same answer, the page isn't saved. A mark holds only for the exact text and meaning he saw. Trying many models on the same 20 books flatters the winner a little, so the winner is confirmed on the 500-book pilot before it tags the full index.

## The AI reviewer: a second opinion

A stronger model that did none of the tagging (Opus) marks the same 20 pages after Grim has finished. It sees what he sees and isn't told whose word is whose. **It never counts towards Gate 1:** a Claude model grading Claude's tags can share its blind spots, and our pick judge graded too generously against real readers (3.22).

It's worth having because Grim can't read 500 books by hand. It can be relied on for later checks, with his spot checks, only if all three hold. If Grim turns away fewer than 8 real words, the answer is "can't tell":

| Check | Bar | Why |
|---|---|---|
| Agreement with Grim beyond luck (Cohen's kappa), planted words left out | At least 0.6, with at least 8 real words he turned away | The bar already used for the second judge (3.21). Planted words are easy, so counting them would flatter it |
| Planted wrong words turned away | At least 3 in 4 | The same bar as Grim's |
| Its score for the main model against his | Within 10 points | So it isn't more generous or stricter overall |

## Limits

- Planted words catch careless marking, not mild generosity: they come from distant families, so they're easier to spot than a near miss. The report shows how many got through, next to the score.
- One person decides. The AI reviewer is a second opinion, not a second person: a second person on the same 20 would show which words are fuzzy.
- 40 real books can't prove a rare word. Any word used on fewer than 5 books stays "unproven" until the 500-book pilot.
- Hiding names lowers the chance the AI recognises a book. A famous character's name can still give it away.
- Most of Grim's 10 are well-known nonfiction, so his answer key says little about lesser-known fiction.

## Pro check

- **Standard practice added:** definitions with near misses, a repeat run, and a test set never used for tuning, with a second one kept sealed.
- **Second opinion:** a stronger AI reviewer that has to match Grim before it's relied on.
- **Outside check:** Grim's answer key and blind review, with planted errors so the check can fail.
- **Left out:** ingredient tags, a database, a pass mark for anything we have no baseline for.

## Practice changes, Dec 26, 2026

Both models tagged the 20 practice books (Sonnet twice, about $0.21 in all). Only practice books were read; Grim's answer key wasn't used. Claude checked every word against its description, knowing which model wrote it, and would question 9 of Sonnet's 71 and 12 of Haiku's 71. That's one unblinded opinion, not a result. **Gate 1, its 80% and every rule above are unchanged.** Changes, all before the review books are tagged (`tagger-v2`, vocabulary v0.3):

- ***Curious* is narrower:** only when the hunt for answers is the fun. Sonnet gave it to a Lincoln biography and to a novel narrated by a liar.
- ***Informative* covers introductions and scholarly guides.** An introduction to Hegel got no mood from Sonnet.
- **"No word fits" is for feelings only,** not plots, topics or structure.
- **Summaries are checked in code.** One ended in a stray "0", and one talked about its instructions. A slip is asked about once more, and only the new summary is taken: the tags stay as first given. Both complete answers are kept and checked, so asking again can't hide a broken rule. If it slips twice, the tags still count and the summary is flagged.
- **The report shows hints apart from stronger words,** for information. Gate 1 counts both.
- **Haiku is asked twice too** (`cheap-repeat`), since it may become the working choice.

**Left alone:** the number of words per book (hints looked about as good as stronger words), the five-mood limit until after Gate 1, and the 60 moods (no pair was swapped more than once).

**How the rerun is judged,** on Sonnet's two new passes (`practice-v2`, `practice-v2-2`), set before running them. The words, with the 9 Claude questioned, are in `evals/tags/practice-v1-words.json`. Haiku's are read the same way but don't decide:

| Check | Keep if | If not |
|---|---|---|
| *Curious* | Gone from *Origin*, *Attention-Seeking Behaviour* and *Differ We Must*, in both passes | Go back to the old meaning |
| *Informative* | The Hegel introduction gets it in at least one pass | Go back to the old meaning |
| Summaries | None flagged | Read the flagged ones; the tags aren't affected |
| Other good words | At most 5 of the 62 words Claude didn't question are missing from both passes | Go back to the old instructions |
| Steadiness | Same mood both times at least 75% (81% before; a few points either way is luck on 20 books) | Go back to the old instructions |

This is the only tuning round. A miss is undone, not tuned again. If only one meaning is undone, that mix goes to the trial as it is: each half has been run. Then the instructions are locked.

**Limits:**
- Grim marked his answer key with v0.2's meanings of *curious* and *informative*, so read those two words loosely there. The key has no pass mark.
- The blind review shows each word's meaning, so he'll judge those two by the new ones. "Includes introductions and scholarly guides" makes *informative* easier to accept for such a book. That is what we now mean by the word, but it could lift the score slightly.
- *Curious*'s near miss is now *informative*, the word it was confused with, instead of *wondrous*.

## Rerun result, Dec 26, 2026: the new wording is dropped, and the instructions are locked

Both models tagged the practice books twice more with `tagger-v2` (about $0.20). No rule was broken. Against the table above:

| Check | Result | |
|---|---|---|
| *Curious* | Still on *Origin* in one of the two passes | Miss |
| *Informative* | Hegel got no mood in either pass, and Sonnet stopped using the word altogether (it was on two books before) | Miss |
| Summaries | None flagged | Pass |
| Other good words | 6 of 62 missing from both passes; 4 of the 6 are *curious* or *informative* | Miss |
| Steadiness | 76% | Pass |

**So we go back, as the table says:** the old meanings and the old instructions, word for word (vocabulary v0.2, instructions `dc1b61718c`, the same fingerprint as the first practice runs). `tagger-v3` is those instructions plus the code-only summary check, which doesn't change what the AI is told. The hint line in the report and Haiku's second run also stay.

**The instructions and the list are now locked** until Gate 1. The limits above about the new meanings no longer apply: the review page and the answer key both use v0.2's. The review's warm-ups come from the first practice run.

**Known weak spots going in,** left for Gate 1 to measure: Sonnet uses *curious* too loosely, and a short scholarly book may get no mood.

**Also learned:** Haiku was less steady than Sonnet, giving the same mood both times 63% of the time against 76% (on v2). The trial's `cheap-repeat` run measures it on the real books. A less steady model isn't necessarily a worse one, since several words can fit a book, but its tags depend more on luck.

## Review 1 didn't count, and the retake's page is fixed, Dec 27, 2026

**What happened:** Grim finished all 20 books. Three were marked all Fits, and only 8 had any Doesn't. With one planted word per book, at best 8 of 11 judged ones (73%) were turned away, under the 3 in 4 needed. **No score was worked out or shown, and the file saying whose word is whose wasn't opened.** The marks aren't saved to the answer sheet.

**What was wrong with the page,** from Grim's feedback and a second look:
- **Too many words:** 7 to 8 a book on average, up to 12, some of them Hardcover's, which decide nothing.
- **The planted words were never checked.** They were drawn from unrelated families, but a general word can still fit, so some misses may not have been careless. The plan allowed for that by asking for 3 in 4 rather than 4 in 4, but nobody knew how often it happened.
- **"Fits" was loose.** The page only said it needn't be the best word, and Claude's advice beforehand leaned the same way.
- **It was long.** Grim said it took a while and that he needs to be fresh for the next one. He also thought the bar was tough for this test. The bars stay; the retake can be done in two sittings.

**What changes, for the one retake and any review of the sealed books:**
- Hardcover's words leave the page, and with them its score for context.
- A model that did none of the tagging (Opus) confirms that nothing in the text supports a planted word before it's used, for about $0.25. It comes first from words already on that book's first page that no model gave. Every model word is familiar by now, so if only the wrong word were new, he could spot it from memory. Where a new wrong word is needed, a new word that does fit goes in beside it and is never scored. A book where neither works gets no planted word; at least 18 of the 20 must have one.
- The page says what Fits means: he could point to something in the description or subjects that supports the book feeling this way to read. The AI reviewer gets the same rule.
- After the review, the report lists the words each model used on the most books. A word can be right every time and still not help tell books apart. No pass mark.

**What doesn't change:** at least 80% of the main model's words fit, at least 3 in 4 planted words turned away, at least 45 words judged, one retake, then a second person. The books, the tags and the instructions are the same.

**Limits, said plainly:**
- These changes came after a review that missed its check, though before any score was known. Checked wrong words are easier to spot, so keeping 3 in 4 makes that check easier in effect. Passing it shows careful marking, not that he'd catch a near miss.
- The clearer rule asks for evidence, so it may lower the AI's score as easily as raise it.
- Grim has seen these 20 books and most of the words once, so some marks may come from memory. A few days between the two helps. Where two new words sit side by side, exactly one is wrong, so someone who remembered the first page could guess better than blind.
- Opus both picks the planted and added words and is the AI reviewer, so its marks on them don't count: turning the planted ones away no longer says anything about it. Its agreement with Grim, which leaves those words out, is what decides.

## Gate 1 result, Dec 27, 2026: a narrow miss, and we go ahead anyway

The retake counted: Grim marked all 20 books with no Can't say, and 19 of the 20 planted words were turned away.

| Measure | Sonnet (main) | Haiku |
|---|---|---|
| **Words that fit** | **77%** (56 of 73), needed 80% | 76% (58 of 76) |
| Likely range | 65% to 88% | Against Sonnet: 10 points lower to 8 higher |
| Clear or strong words | 82% (40 of 49) | 86% (44 of 51) |
| Hints | 67% (16 of 24) | 56% (14 of 25) |
| Same mood both times | 77% | 61% |

- **Rules:** none broken.
- **Fame:** well-known books 76%, lesser-known 77%, with about as many moods each (3.7 and 3.6). Hiding names did its job.
- **The AI reviewer isn't reliable enough.** Agreement beyond luck was 0.31 (0.6 needed). It approved 91% of Sonnet's words against Grim's 77%, and turned away only 9 of the 26 real words he did. It can't check the pilot in his place.
- **Grim's own books:** 14 of his 45 moods were the same word, 11 more a close one.
- **Cost:** about $1.65 for the whole trial.

**This is a miss, and it isn't being relabelled.** The plan's next step was a fix and a review of the sealed books. Grim chose to go ahead instead (decision 6.32, with the reasons).

**What the result can't tell us.** Grim marked the same books twice, first with "it only has to fit", then with "could you point to something?". Of 108 words he answered firmly both times, 86 stayed the same, 22 moved from Fits to Doesn't (17 were the models' words, 5 planted or added ones), and none moved back. So part of the miss is probably the wording of the question. He had also seen the books before and knew the first review hadn't counted, so the wording may not be the only cause. Looking afterwards at the 13 clear or strong words he turned away, Claude thought he was strict on 4, the AI overreached on 3, and 6 could go either way. That look covered only the words he rejected, so it can't correct the score, and his marks weren't changed.

**One correction:** Claude's read of the practice books said hints were about as good as stronger words. Grim's review says they aren't: clearly for Haiku, while Sonnet's gap could still be luck (8 of its 17 misses were hints).

**Carried to the 500-book pilot.** Two suggestions from Claude, for Grim to settle before anyone marks anything:
- **Ask what the app needs:** "If a reader asked for a book that feels like this, would they be happy to get this one?" Agree first on what result would make us stop. The sealed books are used once.
- **Steer with mood tags, never enforce with them.** A reader's hard rules are promises (3.9), and a missing tag would break one silently.

**Still open:** the limit of five moods a book, which Grim found tight. 37 words were used on fewer than 5 books and 11 never, so they stay unproven until the pilot.
