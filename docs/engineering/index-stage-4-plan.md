# Index stage 4: loading the books

> **Status:** Living until stage 4 is done · Written Dec 29, 2026, before anything was built; approved by Grim when its pull request was merged. It follows the [book index design](./book-index-design.md) (stage 4 and Part 7) and decision [6.34](../decisions.md).

**The question:** can one command turn raw catalog records into books the engine can match readers to, at a cost and size we can afford?

## What the pipeline does to each book

| Step | What happens | If it goes wrong |
|---|---|---|
| 1. Collect | Open Library's record, plus Hardcover's description, genres and page count | Kept as received, so nothing is asked for twice |
| 2. Check | Real description, English edition, page count, author, publisher; no form or age group the catalogs say we don't take | A bad edition or ISBN is dropped; a book that fails is left out, and the reason counted |
| 3. Merge | One clean record, each fact marked with its source | Lookalikes are held for a check, never merged by themselves |
| 4. Facts (new) | A small AI call fills in what the catalogs don't say (below) | "Can't tell" is stored as nothing |
| 5. Check again | The same form and age rules, now with the AI's answers: poetry, textbooks, children's books and the like are left out | Counted, and listed for a quick look |
| 6. Moods | The tagger from stage 2, exactly as it is | The book waits and is retried |
| 7. Save | Into Neon with the pipeline's login | Each book saves whole or not at all; a rerun carries on where it stopped and doesn't pay twice: every AI answer, "can't tell" included, is kept in a file |
| 8. Report | Size, cost, covers, gaps, books left out and why, and how famous the set is | |

## The new part: facts the engine needs

Readers' answers filter on fiction or nonfiction and age group, and the catalogs stated them outright for 64 and 7 of 80 real books (Dec 28). Setting and ingredients ("lighthouse", "found family") have only patchy subjects.

**One separate AI call per book**, on the same model as the tagger, reads the description and the catalogs' subjects and genres, and records:
- **Fiction or nonfiction, form, and age group,** from the design's lists, or "can't tell"
- **Setting:** place and time, a few words each
- **Up to five key ingredients,** short phrases with no fixed list

**Rules**
- **It never touches the mood tagger.** A separate call, so Gate 1's result still holds.
- **The catalogs win.** The AI's answer is used only where they're silent, and is marked as ours and unsure. Where they disagree, the book goes in the report.
- **The AI can keep a book out, but never vouch for one.** If it says poetry or children's, the book is left out. A category only the AI supplied may be used to filter once it passes its mark, but the eval judge doesn't see it as a fact: a reader's rule that only our AI supports still counts as unproven (3.9). Stage 8 shows how often that happens.
- **It's kept in its own table,** with the model, instructions and source texts that made it, so we always know what each answer rests on. That's one database change, plus the code that saves, reads and removes it.
- **Taking out a catalog keeps our own work by default** (6.34). Its descriptions, labels, page counts and covers go; our moods, summaries and facts stay, still marked with what they were made from. A stricter setting removes those too, if we're ever told to. Today's command only does the strict version, so this is part of the build.
- **Title and author stay hidden,** as in the tagger, so famous books don't get richer facts from the AI's memory.

**Asked twice (Grim, Dec 29).** On the 50 books the AI answers the new facts twice, separately. Fiction or nonfiction, form and age group are kept only when both answers agree; otherwise they're "can't tell". Setting and ingredients are compared by eye. How often the answers change decides whether every book is asked twice at 500 and beyond, which would add about $3 for 12,000 books. The mood tagger had this test in stage 2.

**Pass marks, set now:**
- **Fiction or nonfiction:** agrees with the catalogs on at least 95% of the books where a subject or genre says "fiction" or "nonfiction" in so many words. For this test **those words are hidden from the AI**, or it would be marked on answers it was given. With about 40 such books, two misses are allowed: enough to catch a bad method, not to prove a good one, so it's measured again at 500. Under the mark, it isn't used to filter.
- **Age group:** too few catalog labels to test on 50 books. It's checked by hand at 500, and no promise to a reader rests on it before then.
- **Form:** Grim skims it on the browsing page, along with every book left out because of it.
- **Setting and ingredients:** Grim skims them too. They only help matching; they never rule a book out.

## Two steps, each with a stop

**Step 1: about 50 books (one session, a few cents, capped at $0.25)**
- Uses trial books already saved in Grim's Codespace, never the 20 sealed ones, so there's nothing new to look up.
- Practice database first, then Neon.
- **Passes if:** every book is saved or left out for a stated reason; running it again changes nothing and costs nothing; the fiction or nonfiction mark is met; Grim has looked through it on the browsing page.
- **Then Neon is emptied,** once, by Grim with the owner's login (the pipeline's can't). It's an exception to "IDs are never deleted" (6.33), allowed only because nothing points at these books yet. IDs are worked out from catalog IDs, so a book loaded again the same way gets the same one.

**Step 2: the 500-book pilot (one to two sessions, under $1, capped at $1)**
- **Books come from Open Library's monthly download,** as the design says. Its rules ask for that instead of bulk lookups. The three files needed (books, editions, authors) are about 12.6 GB, so the script reads them as they arrive and keeps only what passes. The download's date is recorded, so the set can be rebuilt.
- Selection follows Part 7: allowed forms, quality bar, coverage first, at most 5 books an author, a fixed seed.
- **Page counts:** when Open Library has none, Hardcover's is used without replacing the edition, so the publisher and ISBN aren't lost.
- **Measures for Gate 2:** size and cost per book, speed from Vercel, covers by source, possible duplicates, fame mix.
- **Checks by hand:** 20 covers, the age groups, and the moods on the sealed books (decision 6.32), with the question and the stop line agreed first.

**Gate 2** then decides how many books to load.

## Left out on purpose
- **More than five moods a book.** Only if the pilot shows five is too few.
- **Things readers want to avoid.** Blurbs rarely say, so tagging them would be unreliable. **To decide before the friend test:** what we tell readers we can promise.
- **Search by meaning.** It gets its own small test before stage 8. The setting and ingredients recorded here feed it.
- **Enhanced covers and rarity.** The cover track's job.

## Pro check
- **Added:** a stop after 50 books; a rerun that must change nothing; pass marks set before looking; the real download tried at 500 books, not first at 10,000.
- **Changed:** the new facts are a separate call, not extra questions for the tagger.
- **Ruled out:** retagging, more moods, a fixed list of ingredients.
