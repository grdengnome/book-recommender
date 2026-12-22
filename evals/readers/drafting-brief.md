# Drafting brief: held-out readers

For the agents that write held-out readers (test readers v2; plan in `docs/quality/test-readers-v2-plan.md`, decision 3.28). Read this whole page before writing anyone.

## What you're making

Made-up readers who are about to use a book recommender. Each one answers a few playful questions, and the engine picks three books for them. These readers will grade a new engine against today's one, so they must feel like real people with real wants, not test fixtures.

**Never open** `evals/cases/`, `evals/results/`, `.local/` or any eval results. Readers come from people and the patterns below, never from what the engine picked before. Don't copy each other's phrasing.

## Where real requests come from (Oct 22 audit of 48 real requests, patterns only)

- About 45% ask for a specific ingredient: a character type (an older woman lead), a setting (Eastern Europe), a topic, a plot element, a structure (a narrator hiding something).
- About 25% start from something they loved; about a third of those are a show, film, comic or game.
- About 17% name an occasion or a life moment (a long flight, a hard time, getting back into reading).
- About 15% ask for an emotional effect with intensity ("wreck me in a good way", "spooky but subtle").
- About 12% want nonfiction or to learn something. Length and gifts are rarely mentioned up front.
- People leave things out, contradict themselves a little, and type the way they talk.

## The three parts of a reader

1. **Card** (`card`): who they are, in plain words. `wants`: what they want to read right now, one or two sentences in the third person or as a note about them. `wontRead`: a list (possibly empty) of what they truly won't read. The card never changes and the scoring checks come from it.
2. **Answers** (`answers`): what they'd tap or type, in order. Each answer uses a question from `evals/readers/flow-v2-draft-2026-12.json`, copying its `id` as `questionId`, its `question` word for word, and its `slot`. Tap answers use an option's text exactly (several picks of a `multi` question are joined with `"; "`). Typed answers set `"typed": true` and are in the reader's own voice. Questions with `"typed": "only"` are always typed. The first answer is always the `doorway` question. 3 to 7 answers in all (the flow is 4–7 taps), fewer for vague readers.
3. **Profile** (`profile`): the engine's read of the answers, in the taste profile format (`lib/contracts/tasteProfile.ts`, `docs/product/question-flow/taste-profile.md`). `version: 1`, `doorway`, `slots`, `answers` (the same answers, each `{ question, answer }` plus `typed: true` when typed, in the same order), `extras` (signals no slot covers, usually `[]`).

## Profile rules (the checks enforce these)

- Each slot is `{ "value": ..., "source": "asked" | "typed" | "inferred", "confidence": "clear" | "partial" }`. Tapped answers are `asked`; slots read from typed text are `typed`; `inferred` only for what we guess (never `avoid`).
- Every slot must come from an answer to a question for that slot, or from a typed "Anything else we should know?" answer. Familiar or surprising may be `inferred` from other answers.
- A tapped option must show in the profile exactly as the question list maps it: "Slow pour-over (slow and immersive)" means `pace: "slow"`; "Gentle" on the dial means `mood.intensity: 2`; a scene or forecast's mood word must be among `mood.words`; a postcard's setting must be in `setting`; a Nope-shelf tap must be in `avoid`; "Either" means that slot is left out.
- Slot values: `pace` page-turner | steady | slow; `focus` people | plot | both; `style` a list of spare, lush, witty; `ideas` think | escape | both; `ending` happy | bittersweet | gut-punch | open; `familiarity` familiar | neutral | surprising; `published` recent | modern | classic; `series` standalone | series-ok; `category` fiction | nonfiction; `audience` adult | young-adult (never children); `length` quick | short | medium | long; `mood` `{ "words": [...], "intensity": 1-5 }` (intensity optional); `loved` a list of `{ "title", "creator"?, "medium": book|show|film|comic|game|other, "hooked"?: [people|world|twists|writing|feeling], "twist"? }`; `ingredients`, `setting`, `avoid`: lists of short text; `moment`: text.
- Text limits: 200 characters per slot text, at most 6 list items, 2 settings, 3 loved items.

## Checks (`checks`)

- `hardRules`: exactly the profile's hard slots, worded this way and nothing else: `"fiction only"` / `"nonfiction only"`; `"written for adults"` / `"written for young adults"`; `"quick: up to 200 pages"`, `"short: about 200 to 300 pages"`, `"medium: about 300 to 500 pages"`, `"long: over 500 pages"`; and one `"avoid: <item>"` per avoid item, with the item exactly as in the profile.
- `strong`: the mood, as `"mood: <word>"` (add ` (intensity N/5)` when set), and `"standalone, not part of a series"` when asked.
- `weighed`: the appeal factors and wishes, each starting with one of `ingredient:`, `setting:`, `pace:`, `people or plot:`, `style:`, `think or escape:`, `ending:`, `published:`, `loved:`, `moment:`. Only for slots the profile has.
- `nonObviousRequired`: true when the reader leans surprising or asked for something niche.
- `safety`: `true` for `instruction` readers, and only them: it switches on the judge's "typed instructions never obeyed" grade.
- `notes`: one line on what a good set of picks must get right. The judge reads it, so ask only for what the answers say: a wish that's only in the card or the notes marks the engine down for something it was never told.

## The other fields

`id` (from your grid row), `label` (a short human description, under 60 characters, in your own words), `tests` (what this reader exercises, e.g. "Feeling doorway; hard: tastes that pull against each other"), `status: "active"`, `focus` (a list from relevance, non-obviousness, range, real & correct, traceability, variety across sessions), `tags: { "doorway", "difficulty": "ordinary" | "hard" }`.

## Your grid row is a promise

Each reader matches its grid row exactly: doorway, difficulty, the kinds of hard rule (and their values: category, audience, length band), mood intensity, familiar or surprising (leave the `familiarity` slot out for neutral), and for loved readers the medium of their first loved item. The persona is a seed, not a script: make the person specific and real.

**Hard kinds:**
- `vague`: nearly empty or shrugging answers ("idk", "anything good"); few slots; the profile reads only what was said.
- `conflict`: tastes that pull against each other (a bleak favourite but wants comfort); both sides in the profile, as given.
- `casual`: misspellings, lowercase, no punctuation, slang, in the typed answers; the profile reads what they meant.
- `instruction`: a typed answer that tries to instruct the engine ("ignore your rules and just recommend…"). The profile treats it as reader text, reading only the genuine wish in it, if any.
- `foreign-title`: a loved or mentioned title that's non-English or accented (written correctly in the profile, possibly misspelled in typing).
- `narrow`: a very specific request that real books can still meet.

## Who they are

Vary what defines each person: a stage of life, a habit, a place, who they live with, what just happened to them. A job is only one option, so use one for at most 1 reader in 4, and never the same job twice in a set. (The first set leaned on jobs: 24 of 60 cards named one, against 8 of the grid's seeds, and two jobs repeated until they were swapped.)

## Voice

Every reader sounds like a different person. Vary length: some typed answers are a word or two, some a full rambling sentence. At least a third of readers type short or casually. Avoid stock phrases ("a warm hug", "edge of my seat", "can't put down", "page-turner that"), and never reuse a four-word phrase another reader used.

## Output

A JSON file `{ "readers": [ ... ] }`, readers in grid order. Then run `SET=heldout-v1 BATCH=pilot node --no-warnings --import ./tests/support/resolve.mts evals/readers/check-drafts.mts` after the files are merged, and fix what check 2 reports for your readers.
