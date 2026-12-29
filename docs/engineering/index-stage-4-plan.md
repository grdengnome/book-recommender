# Index stage 4: loading the books

> **Status:** Draft for Grim to approve (Dec 29, 2026). Nothing here is built yet. The design it follows is the [book index design](./book-index-design.md), stage 4 and Part 7. Merging the pull request that adds this page approves it.

**The question:** can one command turn raw catalog records into books the engine can match readers to, at a cost and size we can afford?

## What the pipeline does to each book

| Step | What happens | If it goes wrong |
|---|---|---|
| 1. Collect | Open Library's record, plus Hardcover's description, genres and page count | Kept as received, so nothing is asked for twice |
| 2. Check | Real description, English edition, page count, author, publisher; allowed forms only | A bad edition or ISBN is dropped; a book that fails is left out, and the reason counted |
| 3. Merge | One clean record, each fact marked with its source | Lookalikes are held for a check, never merged by themselves |
| 4. Facts (new) | A small AI call fills in what the catalogs don't say (below) | "Can't tell" is stored as nothing |
| 5. Moods | The tagger from stage 2, exactly as it is | The book waits and is retried |
| 6. Save | Into Neon with the pipeline's login | Each book saves whole or not at all; a rerun carries on where it stopped and doesn't pay twice |
| 7. Report | Size, cost, covers, gaps, books left out and why, and how famous the set is | |

## The new part: facts the engine needs

Readers' answers filter on fiction or nonfiction and age group, and the catalogs stated them outright for 64 and 7 of 80 real books (Dec 28). Setting and ingredients ("lighthouse", "found family") have only patchy subjects.

**One separate AI call per book**, on the same model as the tagger, records:
- **Fiction or nonfiction, form, and age group,** from the design's lists, or "can't tell"
- **Setting:** place and time, a few words each
- **Up to five key ingredients,** short phrases with no fixed list

**Rules**
- **It never touches the mood tagger.** A separate call, so Gate 1's result still holds.
- **The catalogs win.** The AI's answer is used only where they're silent, and is marked as ours and unsure. Where they disagree, the book goes in the report.
- **It's stored like the moods,** with the model, instructions and source texts that made it, so taking out a catalog takes out what was made from its text. That needs one small database change.
- **Title and author stay hidden,** as in the tagger, so famous books don't get richer facts from the AI's memory.

**Pass marks, set now:**
- **Fiction or nonfiction:** agrees with the catalogs on at least 95% of the books where they say. Under that, it isn't used to filter.
- **Age group:** too few catalog labels to test on 50 books. It's checked by hand at 500, and no promise to a reader rests on it before then.
- **Form, setting and ingredients:** Grim skims them on the browsing page. They only help matching; they never rule a book out.

## Two steps, each with a stop

**Step 1: about 50 books (one session, a few cents, capped at $0.25)**
- Uses trial books already saved, never the 20 sealed ones, so there's nothing new to look up.
- Practice database first, then Neon.
- **Passes if:** every book is saved or left out for a stated reason; running it again changes nothing and costs nothing; the fiction or nonfiction mark is met; Grim has looked through it on the browsing page.
- **Then Neon is emptied.** Nothing points at these books yet, so it's the one time that's free to do.

**Step 2: the 500-book pilot (one to two sessions, under $1, capped at $1)**
- **Books come from Open Library's monthly download,** as the design says. Its rules ask for that instead of bulk lookups. The two files needed are about 12 GB, so the script reads them as they arrive and keeps only what passes.
- Selection follows Part 7: allowed forms, quality bar, coverage first, at most 5 books an author, a fixed seed.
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
