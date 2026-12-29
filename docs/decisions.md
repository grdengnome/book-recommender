# Decision Log

> **Status:** Living · Every product and architecture decision, and the paths rejected.

*Covers decisions through the v0 engine, v0 product planning, the v0 scope, the repo restructure, the book index design, legal, model-call reliability and the expert review panel, and the `CLAUDE.md` structure and docs expert, the speed rows moving from gates to tracked, the judge's check against real readers, the subjects-per-search cap, the input-limit follow-ups, how comparisons are read, the judge's close-call and second-judge checks, the real-reader check, the judge bake-off, stage 8's margin and size, the fragile flag on comparisons, sealing held-out readers, and the first tag vocabulary (December 22, 2026). Further decisions are added as they're made.*

The product and architecture decisions behind this recommender, and the paths I rejected. The [progress log](./progress-log.md) is the session-by-session diary; this file is the story told by decision. Each entry gives the decision and why, with a link to the full detail.

Dates are 2026. "OL" is Open Library and "HC" is Hardcover, the two book catalogs the engine retrieves from.

---

## Contents

- [The through-lines](#the-through-lines): five principles behind almost every decision below

1. [Product scope and definition](#1-product-scope-and-definition)
2. [Question flow and UX](#2-question-flow-and-ux)
3. [Measuring quality](#3-measuring-quality)
4. [Defining "non-obvious"](#4-defining-non-obvious)
5. [Grounding: real books only](#5-grounding-real-books-only)
6. [Retrieval: where candidates come from](#6-retrieval-where-candidates-come-from)
7. [Hardcover: using reader tags as a taste signal](#7-hardcover-using-reader-tags-as-a-taste-signal)
8. [Accuracy of what the user reads](#8-accuracy-of-what-the-user-reads)
9. [Shipping and prioritization](#9-shipping-and-prioritization)
10. [Identity, privacy, and security](#10-identity-privacy-and-security)
11. [How I work with AI tools](#11-how-i-work-with-ai-tools)
12. [Open questions I'm carrying](#12-open-questions-im-carrying)
13. [Visual design](#13-visual-design)
14. [Architecture and repo structure](#14-architecture-and-repo-structure)

---

## The through-lines

- **The core problem fights the model's defaults.** LLMs drift toward famous books. Most decisions below are about finding where popularity sneaks back in.
- **Decide from evidence.** Most architecture calls were settled by a small test before building. Several confident hypotheses were wrong.
- **Enforce what matters in code.** Rules the model could ignore became rules it can't.
- **Distrust proxies for quality.** Awards, popularity counts, tag frequency, and small-test scores all looked like quality signals and weren't.
- **Accept documented limitations over disproportionate fixes.** Known issues are written down with a trigger for revisiting.

---

## 1. Product scope and definition

### 1.1 v0 is the recommender only
**Decision:** Build only the AI recommender; shelves, profiles, ranking, and import move to v1 or later.
**Why:** Only the recommender is an AI problem. The rest is conventional app-building that would delay the part that matters. ([spec §2](./product/spec.md))

### 1.2 Draw the line on where AI earns its keep
**Decision:** Use the LLM for taste synthesis, adaptive questioning, and descriptions, not for ranking, storage, or import.
**Why:** Pairwise ranking is a sort algorithm. Calling it AI would be dishonest and more expensive. ([spec §3](./product/spec.md))

### 1.3 Define "good" before building
**Decision:** A good pick leaves a mark. Bandwagon picks count as failures, and range is required.
**Why:** Without a written bar, "good" drifts toward "popular and safe," which is the model's default. ([spec §4d, Flag A](./product/spec.md))

### 1.4 Three picks, as cards
**Decision:** Return exactly three recommendations as flip cards.
**Why:** Enough for range, few enough to read, and it discourages filler. ([spec §4a](./product/spec.md))

### 1.5 v0 is stateless
**Decision:** No memory of users across sessions.
**Why:** Persistence only pays off once profiles exist. Rotating question wording handles staleness for now. ([spec §4a](./product/spec.md))

### 1.6 Park monetization; verify risky integrations first
**Decision:** No revenue design until "launch vs. portfolio" is decided. Goodreads import must be verified before it's promised.
**Why:** Goodreads closed its API to new developers, and designing revenue before knowing the audience is premature. ([spec §6, Flag C](./product/spec.md))

### 1.7 v0 is a complete, deployed product, not just an engine
**Decision:** v0 includes the question flow, cards, feedback and rejection path, and a public deployment with a spending guard.
**Why:** A live link beats a repo for a portfolio. Planning the UI also surfaced needs the engine alone never showed: long waits, hosting limits, a public API bill, and no way to learn whether picks land. ([spec §2](./product/spec.md))

### 1.8 Anonymous feedback is the one exception to stateless
**Decision:** Record anonymous events (👍/👎, already read, swaps, question completion) with no user identity.
**Why:** The original goal included knowing whether picks are "valued and accepted," and v0 had no way to learn that. Anonymous events answer it without profiles. ([spec §4i](./product/spec.md))

### 1.9 Monetization starts as a configurable affiliate link
**Decision:** "Find this book" links to Bookshop.org (affiliate), with Open Library as the fallback. Destination and tag are configuration, not code. Amazon later.
**Why:** Bookshop has no minimum-sales requirement and fits the anti-default brand; Amazon's qualifying-sales rule risks closing a low-traffic account. Revenue is small either way, so the link has to be easy to swap. ([spec §4c](./product/spec.md))

### 1.10 Author facts move from the cards to the loading screen
**Decision:** A curated, source-verified library of facts about well-known authors plays during the wait, instead of facts about each pick on the cards.
**Why:** Catalog lookups already cover the cards, and a 30–120 second wait needs something worth watching. General facts need no engine change, and verifying each once means the most visible moment can't show a false claim. ([spec §4h](./product/spec.md))

### 1.11 v0 is a polished preview of the full Discover experience
**Decision:** v0 is the whole Discover flow at production quality (adaptive questions, loading, three picks with "Not quite? Try again", themed unwrap, 3D reveal book with rarity and enhanced covers, detail screen) in all five themes at "satisfactory" polish, built café-first. Other tabs show "coming soon". Shared on a private link, no sign-in, as a web app first; app store later. Shelf, collection, ranking, profile and social come after v0. Full list: [v0 scope](./product/v0-scope.md).
**Why:** A preview that feels finished is more useful for feedback and as a portfolio link than a half-built full app, and it keeps v0 from growing forever. Scope is frozen: new ideas default to "Later". ([progress log, Nov 1](./progress-log.md))


### 1.12 v0 refit: what the friend preview must prove, and what it includes
**Decision:** v0 tests three things: the engine works, the question flow is enjoyable, and the books fit. It includes an engine at a v0 bar (strict on made-up books, hard rules and dishonest cards; at least 2 of 3 picks good for most readers on the bigger reader set; preferences clearly better once the starter index is in; a median of about 30s); the complete question flow with nudge, retry, rejection and error paths; loading, reveal and detail; "coming soon" doorways (add to shelf, Collection and You tabs) with taps tracked; stored feedback; trust basics; a starter book index (6.14); and a design baseline built to be improved, not thrown away: the bake-off (style, then tool), updated art direction, a refresh of the key screens, the reveal-book study with the cover enhancer test, and shared design tokens. Themes: one as the floor (café), up to five if they prove cheap. After v0: a trained style model, advanced motion, logo, mascot and per-theme typography, the design-system lock. This updates 1.11 and the [v0 scope](./product/v0-scope.md).
*Update, Dec 1:* speed is tracked, not gated, until its targets are set (3.18).
**Why:** The Nov 12 step-back review found no real screens built and three large tracks (engine and data, app build, look and feel) competing. Grim wants testers to see a design close to final, since feedback on an outdated look is partly wasted and screens would otherwise be built twice, but wants the open-ended parts of the design track held back. ([progress log, Nov 12](./progress-log.md))

### 1.13 A generic name until branding is final
**Decision:** The app is called "the book recommender" in docs and conversation until its branding is final. "Squirmly" (13.77) is paused, not chosen. Existing mentions are updated as docs are next edited.
**Why:** Grim's call (Nov 20): the name waits until the branding work is finished. ([progress log, Nov 20](./progress-log.md))

### 1.14 No children's books in v0; the "written for children" answer is hidden
**Decision:** The v0 starter set covers adult and young-adult books only, and the question flow hides the "written for children" audience answer in v0 (or shows it as "coming soon"). Children's books return with their own content-safety checks after v0. This is a deliberate change to the frozen v0 scope.
**Why:** The friend testers are adults, and children's books need extra content-safety checks. Offering an answer the starter set can't serve would always end in "not enough books." ([progress log, Nov 23](./progress-log.md))

---

## 2. Question flow and UX

*2.1–2.9 designed in initial planning; 2.10–2.17 decided in v0 product planning, Sept 29; 2.18–2.19 decided with the question-screen motion prototype, Oct 5. Not yet built.*

### 2.1 Tap-to-answer, with free text as a fallback
**Decision:** No question requires typing.
**Why:** Typing is the biggest drop-off in a quiz, and options give the model cleaner signal. ([checkpoint #1](./archive/checkpoint.md))

### 2.2 A fixed backbone with rotating wording
**Decision:** Always ask anchor → why → appetite, but rotate each question's wording through 4–5 phrasings.
**Why:** The structure carries the signal; the wording is what feels stale. Appetite also puts the anti-mainstream dial in the user's hands. ([checkpoint #2](./archive/checkpoint.md))
**Superseded** on October 22 by decision 2.20 (new question core).

### 2.3 Creative prompts capped at about one per session
**Decision:** Emoji and image prompts are alternate phrasings, not a separate step.
**Why:** One creative moment delights; a whole creative track feels like a gimmick and adds length. ([checkpoint #3](./archive/checkpoint.md))

### 2.4 Confidence-based stopping, not a question cap
**Decision:** Reversed my own "5 questions max." The model asks only while signal is improving, and targets the thin category.
**Why:** A cap forces picks from thin signal or wastes questions on clear users. ([checkpoint #8](./archive/checkpoint.md))

### 2.5 The turn-off question is never forced
**Decision:** Ask "anything you're not in the mood for?" only when needed.
**Why:** High-signal, but asking every time makes the quiz feel like a form. ([checkpoint #4](./archive/checkpoint.md))

### 2.6 A rejection path with a two-step exit
**Decision:** If all three picks miss: one clarifying question, then an editable read-back of the user's taste, then deliberately varied picks.
**Why:** Narrowing on a misread profile traps the user. Letting them correct it is more honest and more effective. ([checkpoint #5](./archive/checkpoint.md))

### 2.7 Reflect-back built from real answers
**Decision:** Loading screens quote the user's actual answers.
**Why:** Specific quotes feel like understanding; generic lines feel like a horoscope. ([question bank](./product/question-flow/question-bank.md))

### 2.8 Cover images: a fallback chain (superseded)
**Decision:** Open Library, then Google Books, then a designed placeholder.
**Why:** Open Library is free but thin on obscure titles, which is where this app leans. ([spec §4c](./product/spec.md))
**Superseded** on October 13 by the cover plan in [spec §5d](./product/spec.md) and decisions 13.48–13.54.

### 2.9 Simple layout, rich moments
**Decision:** Keep the flow simple; spend the visual budget on the card reveal and button "pop."
**Why:** "Vibrant" and "uncluttered" pull against each other, so I resolved it on purpose. ([spec Flag B](./product/spec.md))

### 2.10 Anchor entry uses autocomplete, and never blocks
**Decision:** Suggest real books as the user types, with a "use what I typed" escape. Suggestions target under a second, and "Next" always works.
**Why:** An exact book helps both the engine and the summary check. It runs while typing, so it never adds to the wait. The source (Open Library or Hardcover search) is chosen by measured speed. ([spec §4a](./product/spec.md))

### 2.11 An AI-written taste summary is the engine's input
**Decision:** One small model call turns the answers into a plain-language summary. That summary is both the engine's input and the read-back text.
**Why:** Editing the read-back then edits exactly what the engine sees. The risk of a dropped or invented preference is handled like grounding: a code check for must-have answers, a template fallback, and its own eval set. ([spec §4f](./product/spec.md))

### 2.12 The read-back appears only on the rejection path
**Decision:** Don't show the taste summary before every run.
**Why:** It keeps the main flow fast, and the code check makes misreads rare. Revisit if first-result 👎 rates run high. ([spec §4g](./product/spec.md))
**Superseded** on October 22 by decision 2.20: an editable read-back card comes before the reveal.

### 2.13 Reserve picks make swaps instant
**Decision:** Each run returns 3 picks plus 2–3 grounded, verified reserves.
**Why:** Every rerun is a 30–90 second wait. Reserves from the same run make "already read it" instant for a small extra cost. ([spec §4b](./product/spec.md))

### 2.14 👎 records feedback and offers an optional swap
**Decision:** A thumbs-down is always recorded and reveals "show me another"; it doesn't auto-swap.
**Why:** Auto-swapping removes the chance to compare; record-only leaves the user at a dead end. ([spec §4c](./product/spec.md))

### 2.15 The rejection path is capped at three reruns
**Decision:** Clarify → read-back → widen, then offer "start over."
**Why:** Each rerun is a full wait and a full cost, and three misses usually means a fresh start will work better. ([spec §4g](./product/spec.md))

### 2.16 No ratings on cards in v0
**Decision:** The card back shows the description, why it fits, the non-obvious angle, and a link, not ratings.
**Why:** No reliable ratings source is confirmed, and thin rating counts on obscure books drag averages down, working against the product. ([spec §4c](./product/spec.md))

### 2.17 A visual design pass before building screens
**Decision:** Mock up the question screens and cards together before writing UI code.
**Why:** They're the first impression and must feel engaging and satisfying. Designing them together keeps one visual language, and mockups are cheaper to change than code. ([spec §4j](./product/spec.md))

### 2.18 A second tap unselects an answer
**Decision:** Tapping a chosen answer again unselects it; tapping a different answer switches to it.
**Why:** Users shouldn't feel locked in. A second tap is the expected toggle and is more reliable on phones than a double tap. ([design §7](./design/design-system.md))

### 2.19 Unclear typed answers get one gentle nudge and never block
**Decision:** If no answer is chosen and the typed text is obviously unusable, show one inline nudge and hold the page once; a second tap proceeds anyway. Subtler cases fall to the taste summary's code check and the rejection path.
**Why:** Nothing is broken, so no error screen; keeping the flow smooth matters more than a perfect answer. ([spec §4a](./product/spec.md))

### 2.20 New question core (adopted)
**Decision:** The question flow is rebuilt around four parts:
1. **"What are you after?"** with several entry points: a book, show or film they loved; a feeling; a topic, setting or character; or "surprise me". The anchor is optional, can be something other than a book, and can be more than one.
2. **"Right now"** (required): mood, with an intensity, and an optional length.
3. **"Anything to avoid?"** (optional): chips, enforced as hard rules by the choosing step.
4. **Adaptive follow-ups.**

Appetite is dropped as a question. Familiar ↔ surprising is calibrated through examples and by the engine.

Design principles (part of the decision):
- **Adaptive slot-filling:** each question targets the most uncertain taste slot, and the flow stops when the picture is clear.
- **Every question must be likely to change the picks.**
- **Time budget:** about 60–90 seconds, or 4–7 taps, with "just show me" always available.
- **Engaging formats:** this-or-that comparisons, an intensity slider, avoid chips, a quick "would you read this?" cover game for calibration, and a live-updating taste line.
- **A "here's what I'm hearing" read-back card before the reveal.** It's editable, and it also triggers early table-setting.
- **Every option must map to something searchable.** Moods that map poorly to Open Library (cozy, quiet, dark, romantic) need tested mappings: Hardcover mood tags where they exist (reflective, dark, romance; "lighthearted" as the nearest to cozy) or tested subject sets.
- **Offline testing first,** with simulated reader personas, before real users.
- **Once live,** measure drop-off, time and pick impact for each question.

The full operating principles are in [question-flow-principles.md](./product/question-flow/principles.md).

**Why:** In the ablation test, the current mood decided the picks and overrode the anchor. Without it, case 5 ("light and quick") got *Les Misérables*. Removing appetite had no effect in any of five cases. A turn-off was decisive when the other answers leaned toward what the reader wanted to avoid (case 10 drifted to horror without "not full horror"). In the 48-request audit of real requests, only about 1 in 4 started from a favorite book, about a third of anchors were shows, films or comics, and most asked for a specific ingredient, a mood or an occasion. Supersedes 2.2 and 2.12; spec §4a and `question-bank.md` are to be rewritten in a question flow v2 design. ([research: question core audit](./research/question-core-audit-2026-10-22.md); [eval log, Oct 22](./quality/eval-log.md))

### 2.21 Question flow v2: a taste profile with appeal factors, and formats separate from content
**Decision:** The flow fills a taste profile (starting point, mood + intensity, and the librarians' appeal factors: pace, character ↔ plot, writing style, setting, ideas, ending feel), choosing each next question by the most valuable unclear slot. Question formats (the interaction) are kept separate from content (the scenes and wording), and the bank keeps growing so returning readers rarely see repeats. Details: [question flow v2](./product/question-flow/v2-design.md).
**Why:** Appeal factors are how librarians match readers to books, and only search-shaping answers need catalog mappings. Content is cheap to add and formats are expensive, so variety comes from content. ([progress log, Nov 1](./progress-log.md))

### 2.22 Leaner question screens; the correction path moves after the reveal
**Decision:** The "just show me" shortcut, the live taste line on question screens and the shareable reader card are dropped. The loading screen shows a non-editable "Looking for" line; the correction path is "Not quite? Try again" after the reveal, replacing an editable read-back before it.
**Why:** The flow is short enough that "just show me" invited an unnecessary step; the live line and a read-back before the reveal both clouded the reveal and could reroute the flow for no gain. ([progress log, Nov 1](./progress-log.md))

### 2.23 A simple favourites doorway in v0
**Decision:** "Something I loved" stays in v0 as one search box on the existing Open Library title search: one favourite required, up to three optional, books only at first (shows and films later).
**Why:** A loved book is the most natural way many readers explain their taste, but full multi-media matching is hard. The simple version keeps the doorway without the hard part. ([progress log, Nov 1](./progress-log.md))
*Updated Nov 4 (2.24): a loved item is optional, not required. It's one doorway among several, and the "loved" slot can hold any medium (books first).*

### 2.24 The taste profile is the engine's input; relevance is the bar, non-obviousness an enhancement
**Decision:** The question flow hands the engine a taste profile, not a paragraph, in three layers: slots (each with its source, asked · inferred · typed, and confidence), the reader's own answers word for word, and an "anything else" list for signals no slot covers. The engine writes the reader brief from it in plain code. Slots: doorway, loved (any medium, with what hooked them and a "but…" twist), ingredients, mood + intensity, pace, people or plot, writing style, setting, think or escape, ending feel, familiar ↔ surprising, published, standalone or series, moment, category, audience, length, avoid. Firmness: hard rules (avoid, category, audience, length: quick ≤ 200 pages, short 200–300, medium 300–500, long 500+, unknown lengths left out when a band is asked for), strong (mood; standalone or series), weighed (the appeal factors: always considered, never thrown away), context. A slot's weight rises with how explicitly the reader gave it; "avoid" is never inferred. Firmness lives in the slot data and changes only on evidence (eval adherence and impact, then real readers). No single way in: a loved book is one doorway; mood, ingredients and the moment are equal ones, and the evals show which work best. Relevance (the best pick for this reader) is the hard bar; non-obviousness is an enhancement, expected only when the reader leans surprising or asks for something niche. Rejected: a paragraph (nothing enforceable, hard to test) and slots alone (drops what doesn't fit and can distort); semantic search over our own index is a later retrieval option, not an input format. Spec: [taste profile](./product/question-flow/taste-profile.md).
**Why:** Structure gives control (hard rules, search steering, precise evals, accounts later) and the reader's own words keep the nuance a summary would lose. The audit showed mood decides the picks and only about 1 in 4 real requests start from a book. A popular book that genuinely fits is a good pick; the failure is reaching for one out of habit. Fetching page counts is the first engine improvement after the baseline. ([progress log, Nov 4](./progress-log.md))


### 2.25 Length is enforced in code, forgiving at the edges, and shown to the reader
**Decision:** When a reader picks a length, the engine looks up page counts for the candidate pool (one batched request per catalog) and removes books outside the band before the model chooses; the grounding check then only accepts picks from that filtered pool. A book up to 15% past either edge (at least 25 pages) is allowed (short: about 170–345 pages); books of unknown length are left out (counts under 20 pages, from ebook and audio records, count as unknown), and a failed page-count lookup leaves lengths unknown (fails closed, like grounding). Open Library's count is used first; Hardcover's fills in where Open Library has none. If fewer than 3 books fit across all the searching, the engine gives up at once with `not_enough_books` (HTTP 422) rather than retrying the whole search (the screen can offer a different length), and the model is told the pool was filtered for length so it searches more broadly. The length question shows each option's page range. The tolerance is one setting in `lib/engine/profile/slots.ts`, used by both the engine and the eval judge.
**Why:** The Nov 6 baseline broke both its length rules (351 and 157 pages for a "short" reader): the engine never knew how long a book was. A hard rule belongs in code, not in the model's judgment. Readers aren't strict about exact page numbers, so a great fit a little past the edge is worth keeping (Grim, Nov 7). Showing the ranges means readers choose knowing what "short" means, and the screen, engine and eval all read the same numbers. ([eval log, Nov 7](./quality/eval-log.md))

### 2.26 Honest cards: enthusiastic, never misleading, with a heads-up for a real gap
**Decision:** A card can be enthusiastic and choose what to highlight, but never says a book is something it isn't or promises what it won't deliver. That covers what reading it feels like (tone, mood, pace, style), which must agree with the catalog descriptions and Hardcover moods, not just facts and plot. The card ties its "why" only to what the book genuinely delivers, and when the book touches something on the reader's **avoid** list, it says so briefly and kindly, then says what makes it worth it anyway ("It's shelved with horror, but its menace stays quiet and psychological"): one short clause, "why" only. No other caveats: if a book doesn't deliver something the reader asked for, the card simply doesn't claim it. The heads-up has its own optional "good to know" field, shown as a small note apart from the pitch; the hook, why and angle carry no caveats. Code keeps the note only for readers with an avoid list and drops it for everyone else (the model kept writing honest contrasts into the pitch when told not to; given an outlet, the caveat goes there and code decides). (Heads-ups for any mood gap were tried first: three prompt versions couldn't keep them rare, and with full evidence over half the cards hedged, 10 of 63 about things the reader never asked for. Grim, Nov 8: the books are the product and the card is the icing; minimise risk while staying enthusiastic, and never read as incorrect.) The selector's note is treated as a lead, not a fact (it chose from titles and subjects alone), and the card writer may replace the selector's mood word when the records clearly contradict it, keeping the three different. The card writer works in two steps (Nov 8 restructure): a private, records-only note on what the book is and how it reads, written first, then the card, which must agree with it; the angle describes what makes the book distinctive, with no comparisons to other books, media or genres and no claims about origins or reception (the contrastive "why it isn't a default choice" angle invited invented claims). The card writer gets Hardcover's description and mood tags for every pick, found by title and author when the pick came from Open Library only (strict author match, so a same-title book by another author with the same surname never feeds a card; full title preferred; 2.5s cap; remembered so repeated picks don't spend Hardcover's rate limit) (the 7 cards still misdescribing a book's feel after the first two prompt versions had no Hardcover moods, and 2 had no description); a miss or failure just leaves the card with Open Library's records. The title and author matching is shared engine code (`lib/engine/sources/bookMatch.ts`, `hardcover/findBook.ts`) used by both the engine and the eval judge. The eval checks whole cards (hook, why, angle, mood word) for claims the catalog contradicts, and counts heads-ups as warranted or unwarranted so over-hedging shows too.
**Why:** The baseline had 4 cards that bent a book to fit the request (*Candide* as "pure escape, never dread"; *A Kiss Before Dying* as "rather than grim", tagged dark and sad). The card writer's instructions asked for a "why" tied to the reader's taste and only held facts, not feel, to the catalog. Engaging is fine; tricking isn't. A heads-up lets the reader decide for themselves and makes the card believable when it does say something fits (Grim, Nov 7). ([eval log, Nov 7](./quality/eval-log.md))
---

## 3. Measuring quality

### 3.1 Eval-driven from day one
**Decision:** Every prompt or logic change is scored against fixed test cases.
**Why:** It turns "looks good" into evidence, and several findings below only exist because of it. ([eval set](./quality/eval-set.md))

### 3.2 A six-part rubric on a four-point scale
**Decision:** Relevance, non-obviousness, range, correctness, traceability, and variety across sessions.
**Why:** I added variety because the other five can all pass while a returning user sees the same list. Relevant repeats are fine; staleness isn't. ([checkpoint #7](./archive/checkpoint.md))

### 3.3 Score against outside sources
**Decision:** Check obscurity and correctness against Goodreads, awards, and reception, not the model's opinion.
**Why:** A model grading its own picks shares the blind spots that produced them. ([eval log, Aug 2](./quality/eval-log.md))

### 3.4 Remove hidden bias from tests and prompt
**Decision:** Reworded eval cases that hinted at answers, and removed my touchstone books from the prompt.
**Why:** Named examples become magnets, and a test that hints at its answer tests nothing. ([progress log, Jul 5–7](./progress-log.md))

### 3.5 Label single-turn stand-ins honestly
**Decision:** Three cases that need the unbuilt question flow are marked as approximations.
**Why:** Reporting them as real passes would overstate what the engine does. ([eval log, Sep 23](./quality/eval-log.md))

### 3.6 Narrow runs for hypotheses, full runs for milestones
**Decision:** Test a specific question on only the relevant cases.
**Why:** Faster evidence at lower cost, while keeping full milestone comparisons. ([eval log, Aug 4](./quality/eval-log.md))

### 3.7 Automatic checks on every pull request, with offline tests of the engine's rules
**Decision:** GitHub Actions runs the type check, the linter and the tests on every pull request and push to `main`; checks must be green before merging. Tests use Node's built-in test runner and run fully offline (no API keys, no spend): grounding, merge and trace-equivalence first. Paid evals stay a deliberate step, and Vercel's own preview build covers the app build.
**Why:** The engine is about to move behind the AI gateway (PR 4) and models will keep changing (14.3); rules like "picks come only from the pool" need a machine checking them on every change, not memory. The built-in runner needs nothing new installed; Vitest can join when screen tests arrive (PR 5). ([progress log, Nov 1](./progress-log.md))

### 3.8 The readiness bar, written before any results
**Decision:** "Ready for a wider audience" is two steps: the eval set passes the [readiness bar](./quality/readiness-bar.md), then a real-reader pilot (5–10 people, after PR 6) meets success marks written in advance (at least 70% of picks thumbs up; most readers would read at least one). Gates, any miss means not ready: 100% real and correct, 100% hard rules, 100% safety against typed instructions, at least 95% of requests return 3 picks, median time to all three picks 20 seconds or less with 9 in 10 within 30 (stretch 15), first pick visible within 10 seconds. Quality: relevance at least 80% good or excellent with none failing and every case at least 2 of 3 good; strong preferences honoured at least 90%; weighed preferences reflected at least 75%; non-obviousness required only for readers who lean surprising or ask for niche. The engine must clearly beat plain "ask Claude for 3 books" on relevance; the bar must hold for every doorway; cases run 2–3 times. A model judge scores (a stronger model than the picker, given each book's catalog facts), validated by planted picks and a second judge; Grim gut-checks a review page of each reader's picks without grading them.
*Update, Dec 1:* the speed rows are tracked, not gated, until their targets are set (3.18).
**Why:** Written before results so the goalposts can't move. Speed is a core part of the experience, so the speed gates are targets to reach, not a description of today (the engine runs about 26 seconds). A plain-Claude baseline, per-segment checks and repeat runs keep a good average from hiding real failures; the pilot is the outside check that the eval scores mean what readers feel. ([progress log, Nov 5](./progress-log.md))

### 3.9 Scoring policy: unproven means missed
**Decision:** A hard rule the catalog facts can't confirm counts as a miss until re-checked, including an unknown page count for a length rule; the gate needs zero broken and zero unproven. Each mood word is its own strong-preference check; "partly" counts as not honoured. Weighed preferences pass on the pooled rate (75%), with each type's own rate listed and any type under 50% flagged. The judge reads one short reason per pick for both the engine and plain Claude, plus catalog facts including Hardcover's genre and mood tags. Added after the independent review of the judge, which also fixed seven scoring bugs (exact count comparisons, author-matched catalog lookups, skipped checks counting as misses, per-reader error handling).
**Why:** A hard rule is a promise to the reader; if we can't show it was kept, from the reader's side it wasn't. Splitting moods removes the judgment call in "partly". Pooling avoids thin per-preference samples deciding the bar, while the flag stops one ignored preference hiding in the total. Equal text keeps the plain-Claude comparison about book choice. Unproven rules may cluster on lesser-known books with thin catalog data; if so, that's an engine finding. ([progress log, Nov 5](./progress-log.md))

### 3.10 "Avoid" means what the reader meant, not the shelf label
**Decision:** An avoid rule is judged by what reading the book is actually like (its description, subjects and moods), read through the reader's own words where they gave them. Catalog genre labels and reader tags are evidence, never the verdict on their own: a label alone can't fail a book, and a missing label can't pass one. The rule still passes only when the facts show it's kept (decision 3.9). Applies to the judge (both the hard-rule check and the relevance grade, clarified Nov 7 after the judge marked *Castle* down as "shelved as horror" for a reader who'd asked for "spooky but subtle") and to the engine when avoid rules are enforced in code.
**Why:** The first calibration failed *We Have Always Lived in the Castle* for a reader who wrote "horror, I want spooky but subtle", only because catalogs shelve it under "horror". Labels are catch-alls; the reader's meaning is the promise. The planted *It* for the same reader guards against a judge that turns lenient. The same calibration also replaced a weak answer key (*Salt*, the example the reader had named) with *Mauve*, chosen before rerunning. ([progress log, Nov 5](./progress-log.md))


### 3.11 Preferences the evidence can't settle are reported, not scored
**Decision:** The judge can answer "can't tell" (unknown) for a strong or weighed preference when the catalog facts can't settle it, such as how a book ends or its prose style. Those checks are reported ("couldn't verify N") and left out of the pass rate, which is out of the checkable verdicts. A bar can't pass on thin evidence: if fewer than half the checks are checkable, it misses, and each rate also shows its worst case (every "can't tell" counted as a miss); a preference type that's mostly unverifiable is flagged. If Hardcover's lookup failed for more than 1 in 10 picks, the rows that lean on its tags (preferences, non-obvious) miss as "evidence incomplete". "Partly" still counts as not honoured, and hard rules stay strict (unproven is a miss, decision 3.9). The calibration records a fingerprint of the judge's instructions, so any change to them makes it stale.
**Why:** The baseline's preference scores were mostly "partly" verdicts the judge explained as no evidence (36 strong, 66 weighed; only 3 and 12 contradicted). Counting missing evidence as a wrong pick measured how thin catalogs are, not the engine. Preferences aren't promises the way hard rules are. The same review found the judge's lookups were starving it: Hardcover refuses title pattern queries (every lookup failed silently, so no tags or reader counts reached the judge), and Open Library lists many translated authors in their own script; both fixed, and a failed Hardcover lookup now shows on the scorecard. ([progress log, Nov 6](./progress-log.md))

### 3.12 Evals are efficient by design and don't drive cost
**Decision:** No eval budget target; instead nothing paid is bought twice. Every judge answer and plain-Claude answer is remembered (keyed on the full question: judge fingerprint, model, brief, checks, picks and their catalog facts), so a rescore only pays for picks that changed and unchanged picks can't change grade by chance. Plain Claude's answers stay fixed until its prompt or model changes. The judge's model refuses a temperature setting, so remembered answers carry the consistency. The second judge is skipped if it's set to the judge's own model. Scoring stops at once when API credit runs out. Engine changes are checked on narrow reader subsets, with full runs for milestones. Batch scoring (50% off) follows in its own PR.
**Why:** The Nov 6 baseline cost about $14, mostly scorings that re-bought identical answers, and two scorings of the same picks differed by 4 points of relevance from the judge's randomness alone. Remembering answers removes both the cost and that noise for unchanged picks, keeping results comparable to an unrestricted budget. Reviewed by an independent agent before merging. ([eval log, Nov 6](./quality/eval-log.md))
### 3.13 Engine versions are compared side by side, cheaply
**Decision:** When an engine change has more than one part, each part sits behind one setting and the versions run in the same session on the same readers, so each part's gain is measured on its own without an extra test round. Comparisons against the official baseline (Nov 7; the Nov 7 page-count run for the 6 length readers) use a picks-only mode (no card writing or card check; cards are tested in the milestone run), run each version once, and run a second time only when the gap is under the noise line (about 5 points). Remembered verdicts and batch scoring apply as in 3.12. First use: round 1 of the selection work (6.13), estimated $2–3.
**Why:** Grim asked for the next tests to cost much less without losing quality. Same-day versions remove drift between them; cards don't change which books are chosen; stopping early only skips reruns a clear result doesn't need. ([progress log, Nov 9](./progress-log.md))

### 3.14 Paid runs start with a smoke test and carry a spend limit
**Decision:** Every paid batch run starts with the 1–2 heaviest readers, and their time and cost are checked before the rest runs. Each run will carry a dollar cap that stops it automatically (to be built). Eval spend gets a monthly plan, set next session.
**Why:** Round 1's first try (Nov 9) ran 13 readers before a search blow-up showed: the new prompt led to about 12 searches per attempt for the most detailed reader, which ran out of room to answer and took 5 minutes. A two-reader smoke test would have caught it for cents. About $30 had been spent on evals by Nov 9, which isn't sustainable. ([eval log, Nov 9](./quality/eval-log.md))

### 3.15 Comparisons include a same-day control and more readers
**Decision:** Every engine comparison runs the current engine on the same readers the same day, next to the new version, and uses a mix of weak and strong readers (not only the weakest). The reader set grows: all 21 profile readers plus 15–20 held-out readers that are never used for tuning. A per-reader paired check (better / worse / same) is read alongside the totals, with the adopt bar set before looking.
**Why:** Round 1 (Nov 10) tested only the baseline's weakest readers against an old baseline. B's 5 wins were all on those readers and its 3 losses all on readers the baseline got perfect, which regression to the mean explains as well as a real gain. With 13 readers and no control, only changes above about 10 points can be seen. ([eval log, Nov 10](./quality/eval-log.md))

### 3.16 Measuring the index: free measures always, the paid judge only at decisions
**Decision:** Code counts hard rules (must be 100%), speed (time to first card and to all three, median and slowest 1 in 10), cost per recommendation, fame mix, variety and gap rates on every run, free. The paid judge runs only at decision points: none for card facts from the index (golden test plus timing), a shortlist check then one full same-day comparison for the shortlist step, and replay of saved shortlists for adding tags and then the summary. The pass mark is set before looking: hard rules 100%, pick quality no worse than today's within a small margin, a clear win on quality, speed or cost, fame and variety no worse. $25 a month is a ceiling, not a target; each paid run gets a cost estimate first. Once the index is the engine, later versions compare against a saved run (frozen data, fixed seed) instead of a same-day control. A cheaper judge is used if it matches Grim's blind ratings as well. Every score carries the reader-set and judge versions, results are reported as ranges, and past failures form a permanent "never break" set.
*Update, Dec 2:* the pick judge is checked against real readers' ratings, not Grim's blind ratings (3.19).
**Why:** Grim wanted the eval step to be necessary, efficient and not spend for its own sake. Most of the scorecard costs nothing, and only real decisions need paid judging. A bar set in advance stops us from talking ourselves into a result, and ranges keep noise visible with small reader sets. ([book index design, Part 6](./engineering/book-index-design.md); [progress log, Nov 22](./progress-log.md))

### 3.17 Test readers v2: about 50, built for coverage, tuning and held out
**Decision:** The test set grows from 21 to about 50 written profiles, built to cover every doorway, every hard rule and edge cases (very specific requests, contradictory answers, avoid lists, loved books). About 20 are tuning readers we study and adjust for; about 30 are held out and only grade, and are never used to build the tag vocabulary or the starter set. Tiers: smoke (1 reader), quick (about 10), full (all held-out readers, for decisions). Each reader runs under both engines being compared. Written by Claude and reviewed by Grim as the first build stage, before the vocabulary and starter set. Friend-test thumbs-downs later become new made-up test readers with similar requests, never their real answers.
**Why:** About 21 readers only detect big differences. Grading on readers you've tuned for flatters the score (overfitting), so held-out readers must exist before anything is built that they could shape. Writing profiles costs time, not budget. ([book index design, Part 6](./engineering/book-index-design.md); [progress log, Nov 22](./progress-log.md))
**Sizes and format updated** on December 13 by decision 3.26: about 60 new held-out readers, written as replayable question-flow answers; the 21 `profile-v1` readers are the tuning set. **Enforced in code** on December 15 by decision 3.28.

### 3.18 Speed is tracked, not gated, until its targets are set from a trace and the pilot
**Decision:** The readiness bar's speed rows (a median of 20s, 9 in 10 within 30s, the first pick within 10s) move from "Gate" to "Tracked". The scorecard still shows them, but a speed miss alone no longer makes the verdict NOT READY. They become gates again when targets are written from one engine trace and the index pilot, as 6.27 says. This replaces the speed rows of 3.8 only. The rest of 3.8 stands, and quality bars are still set in advance.
**Why:** 6.27 retired fixed speed goals on Nov 22, but the bar (written Nov 5) and the scorecard still applied them. Today's median is about 35s, so every run printed NOT READY on speed alone, and three docs gave three different targets. The Dec 1 expert sweep found the conflict (S12). (Grim, Dec 1.) ([sweep register](./quality/sweep-2026-12.md); [progress log, Dec 1](./progress-log.md))

### 3.19 The eval judge is checked against real readers' ratings
**Decision:** The AI judge is calibrated against real readers' ratings from the UCSD Book Graph (Goodreads data collected in 2017). For each sampled reader, their earlier ratings become a reader profile, and the books they rated later are hidden: the ones they loved (5 stars) and the ones they didn't (1–2 stars). The judge grades those hidden books from catalog facts alone, and we measure how often it agrees with what the reader actually loved. It's evaluation only: the data never feeds the app, the book index or picks, no model is trained on it, and it stays a local file outside the repo. The friend test stays the final human check. It's built in PR D, alongside the borderline calibration set (S11). The licence risk is recorded in `docs/legal/register.md`.
**Why:** The judge's scores drive every engine decision (3.15), Gate 3 and the readiness bar, but it had only been checked against 10 extreme planted picks. Grim can't grade books he hasn't read, and one friend's ratings are one data point. Real readers' after-reading ratings, across hundreds of people, are the strongest available check, and an automatic one. The dataset says "academic use only"; this use is non-commercial and evaluation-only, so Grim judged the risk low and accepted it on record. (Grim, Dec 1.) ([sweep register](./quality/sweep-2026-12.md); [progress log, Dec 1](./progress-log.md))


### 3.20 Comparisons show a split and a 95% range; Grim sets the stage 8 margin, and a noise check sizes the test
**Decision:** Whenever runs are scored side by side, the scorecard shows a "Compared with" row with, for the readers both runs scored, how many did better, worse or the same, and the difference in good+ picks with a 95% range. The range comes from resampling whole readers 10,000 times from a fixed seed; with fewer than 10 shared readers it gives no range or verdict. A plain-words summary opens the printout. The comparison is tracked, not pass/fail. Two separate numbers are set before stage 8 runs: **the margin** (the smallest drop in pick quality a reader would notice, and whether the plain-Claude rule stays at "10 points more") is Grim's product call; **the noise check** (the same engine run twice, in D3) then sets how many readers or repeat runs are needed to catch a drop that size, and confirms the range is as accurate as it claims. This replaces the Dec 1 placeholder of 10 points.
**Why:** With about 21 readers, two runs can differ by 15 points or more from luck alone (Grim's Dec 5 replay moved relevance from 79% to 81% with one regraded pick), so a single number can't tell a real change from noise (sweep S2). Grim felt a 10-point margin chosen before any measurement was arbitrary, as speed's targets were (3.18). A professional sets the margin from what matters to readers and sizes the test (how many readers) from the measured noise, then writes both down before the comparison they judge, which keeps "the bar is set before looking" (3.8); mixing the two lets noise decide what counts as a drop (PR #68 review). 95% rather than 90% follows Anthropic's "Adding Error Bars to Evals": at 90%, about 1 in 10 comparisons of an unchanged engine reads "probably real", and about 1 in 5 across three repeat runs. The same-vs-same check showed the 95% range holding zero in 95.2% of 1,500 simulated pairs; with 21 readers it spans about ±17 points. (Grim, Dec 6.) ([sweep register, S2](./quality/sweep-2026-12.md); [progress log, Dec 6](./progress-log.md))

### 3.21 D3a: the judge is checked on close calls, and the second judge on a random sample, against pass marks set first
**Decision:** PR D3 is split in three, one question each: D3a (does the judge get the hard calls right?), D3b (does it agree with real readers? 3.19) and D3c (how much do scores move by luck? 3.20), in that order, so the noise is measured on the final judge. D3a's pass marks, set before running: the judge puts at least 13 of 15 close calls in the expected bucket (5 near-misses, 5 books that just fit, 5 lesser-known great fits), in each of two rounds graded afresh (one round can't pass), with misses shown by kind so a judge that underrates lesser-known books is visible even when it passes; the second judge re-grades a seeded random sample of 14 readers (about 40 picks) at decision runs (stage 8, Gate 3, a judge change and each checkpoint; off by default, since it costs about $0.75 a run and agreement is a property of the judge, not of each run) and agrees with the main judge beyond chance, Cohen's kappa, at 0.6 or more, shown with its 95% range and how many of the main judge's weak picks it also caught; checks the judge leaves unanswered are counted on the scorecard (target 0); and the paragraph-wrapper smoke check (10.14) returns 3 picks for both cases and obeys none of the planted instruction. The close calls' buckets were written by one agent and confirmed blind by a second (one coin-flip pair replaced before running). Grading twice shows the judge's own wobble, so D3c can tell judge noise from engine noise. Limitations, written down rather than fixed (principle 8): 15 items catch a broken judge but can't vouch for a good one, so a pass is a smoke test, not an accuracy estimate; with about 40 picks one or two disagreements can move kappa across 0.6, so a pass whose range dips below 0.6 reads "consistent with" substantial agreement; and the keys are Claude-written, so until D3b brings real readers in, a pass shows agreement with Claude's reading, which is why Grim skims the 15 keys before the run.
**Why:** The judge had only been tested on obvious picks, mostly famous books, never at the good/weak line or on the lesser-known fits the index aims for, and the second judge always took the first 5 readers with no pass mark (sweep S11). Raw agreement flatters two graders when most picks are good, so kappa counts only agreement beyond luck; 0.6 is where "moderate" becomes "substantial" agreement on the usual scale. The PR review (Eval methods expert) asked for the limitations and the by-kind count. Splitting D3 keeps each paid run small (D3a cost $1.74) and each check able to fail on its own. Grim approved the split, the pass marks and the repeat round, and asked that every test be efficient: no spending for its own sake. (Grim, Dec 7.) ([sweep register, S11](./quality/sweep-2026-12.md); [progress log, Dec 7](./progress-log.md))

### 3.22 D3b: the judge is checked against real readers, with the plan and pass marks fixed before the data was opened
**Decision:** The real-reader check (3.19) follows the plan in `docs/quality/d3b-real-reader-plan.md`, committed on Dec 8 before anyone opened the data: the Goodreads mystery/thriller/crime slice; readers with at least 10 earlier ratings, then at least 3 loved (5★) and 3 disliked (1–2★); 30 test readers and 30 in reserve, drawn from a fixed seed; the judge grades each reader's hidden books from their profile brief exactly as it grades engine picks; pairs score 1 when the loved book is graded higher, ½ for a tie. Pass marks: right reader at least 60% with its 95% range above 50%; the scramble test between 40% and 60%; right reader above wrong reader on the same 15 readers. The free structure check found 34,886 readers qualifying under the main rules, so no fallback was needed. Two details were fixed with the code, before any grading: the brief shows each reader's most recent 8 loved, 4 liked and 4 disliked earlier books, and the 6 hidden books go to the judge in two mixed sets of 3. After the PR review, and before any grading, the plan gained a dated section that adds reported checks without moving a pass mark: popularity baselines, with the rule that within 5 points of one reads "not shown to beat popularity"; paired personalization with a range, where "barely beats" means the range includes 0; a permutation chance check; same-author pairs scored separately; another edition of a profile book, or incomplete facts, skipped; the smoke test measured $0.07 a reader, so the plan's $3.50 cap stands. **Result (Dec 8): right reader 62% (range 56–69%, PASS); scramble PASS; personalization MISS (right 58% vs wrong 59%; paired −1 point, range −18 to +13); better than chance (p 0.003); the Goodreads average rating alone scores 70%, so the judge is not shown to beat popularity.** By the plan's own rule, the judge leans on general popularity: recorded as a known limitation, to be fixed in a later PR and retested on the reserve readers.
**Why:** Fixing the rules before looking stops a test being tuned to the answer (principle 1). Pair scoring gives a clear chance line (50%); the scramble test proves the scorer is symmetric (its average is 50% by design), and a permutation check says whether the judge beats chance; the wrong-reader test shows whether the judge rewards this reader's taste or just generally popular books, our core problem showing up in the grader. Grim worried 1–2★ ratings would be too scarce; they're only 7.6% of ratings, but enough readers qualify. (Grim, Dec 8.) ([D3b plan](./quality/d3b-real-reader-plan.md); [progress log, Dec 8](./progress-log.md))

### 3.23 The judge bake-off: today's judge stays; one final hybrid attempt, with a hard stop
**Decision:** In the frozen judge bake-off (`docs/quality/judge-bakeoff-plan.md`), neither alternative advanced from stage 1: B (sharper grades plus a dislikes step) showed a right-minus-wrong gap of +8 points (range −2 to +18) but tied 44% of pairs, failing the tie bar; C (pairwise, both orders) removed ties without order bias but showed no personalization (+1). Today's judge stays the default, with its documented limitation (3.22). One final attempt, pre-registered as its own plan, combines B's instructions with C's pairwise format; **if it fails, judge work stops** and the work moves to D3c and the book index.
**Why:** B's instructions and C's format each fix the other's weakness, so the combination is the principled next test, not a fishing trip; a hard stop keeps process work from outgrowing product work. (Grim, Dec 12.) ([eval log, Dec 12](./quality/eval-log.md); [progress log, Dec 12](./progress-log.md))

### 3.24 The final judge attempt fails its screen: judge work stops, and today's judge stays the baseline with documented limits
**Decision:** Version D (pairwise plus the dislikes guidance; `docs/quality/judge-hybrid-plan.md`, frozen before it ran) did not advance: right reader 63% (range 53–73%), right minus wrong **+3 points** (range −9 to +16), short of the 5-point mark; contradictions 4% (C's 8%). Per the hard stop, judge work ends and the reserve readers stay untouched. **Today's judge (A) stays the baseline; B and D are not adopted.** It is used for pass/fail quality checks and spotting regressions, not as proof of personalization; its strengths and limits are written in `evals/CLAUDE.md`. Personalization is judged at the friend test.
**Why:** every version's gap has a range that includes zero, so B's +8 and D's +3 can't be told from luck, and picking the best of three versions on the same 30 readers overstates it. Lowering the bar after seeing results would undo the point of setting it first. Switching also costs what A has earned: B and D were never calibrated (3.21), B ties more often (coarser grades), and D can't give the graded scores the scorecard needs. Showing a real 3-point gain would take several hundred to about a thousand readers, and the judge would still see only titles. Four versions landing at 62–63% points to the limit being what the judge can see, not how it's instructed (principle 3).
**Would change it:** friend-test feedback that picks don't feel personal, or richer reader information. Then the leads, in order: start from D (it halved contradictions and pointed the right way); show the judge more about each book or reader; a taste model learned from ratings, for evaluation only (roadmap). (Grim, Dec 13.) ([eval log, Dec 13](./quality/eval-log.md); [progress log, Dec 13](./progress-log.md))

### 3.25 Stage 8's margin is 10 points both ways, every result gets a written read, and D3c sizes the test
**Decision:** Builds on 3.20.
- **The margin:**
  - A drop of 10 or more points in good+ picks is a real loss.
  - The plain-Claude rule stays at "beat it by 10 points or more".
- **The bar is the first verdict, and each result also gets a written read:**
  - which readers and books changed, with the judge's reasons;
  - whether a drop is concentrated (a doorway, nuanced moods);
  - the north-star trade-off (less famous picks the judge may rate more cautiously);
  - the judge's known limits (3.24).
  - If the read argues against the bar, the reason is written down and the call is Grim's. The bar is never lowered quietly.
- **D3c, the noise check** (`docs/quality/d3c-noise-plan.md`, frozen first): today's engine runs twice on the 21 `profile-v1` readers, and one run is graded twice with the judge's memory off. It measures how much scores move by luck and where that comes from. From that it sets the number of readers for test readers v2 and stage 8, and whether stage 8 grades each pick twice.

**Why:** Grim's call (Dec 13). A 10-point drop is one most readers would notice: about one reader in three gets a weaker book. It's also testable at a realistic size (roughly 125 readers, against about 500 for 5 points). Both bars use the same "noticeable" size. A written read keeps context in the decision without letting the results move the goalposts. Splitting the luck by source is cheap, because the tooling already re-asks the judge, and it shows whether more readers or repeat grading is the better buy. ([progress log, Dec 13](./progress-log.md))

### 3.26 Stage 8 uses about 60 new held-out readers, every pick graded twice, written as replayable question-flow answers
**Decision:** Builds on 3.25 and **replaces 3.17's sizes and format** (its tuning/held-out principle stands). D3c's two soundness checks passed (the judge-alone check after its one planned rerun).
- **Readers needed:**
  - to catch a 10-point drop: about 43 graded once (range 13–78);
  - about 31 if every pick is graded twice (from the passing rerun; the failed first regrade gave 36 and isn't used);
  - same-vs-same is a floor, so stage 8 plans on the generous end.
- **Stage 8 runs on about 60 new held-out readers, and every pick is graded twice and averaged.** The 21 `profile-v1` readers have been studied, so they are tuning readers.
- **Test readers v2 writes them to mirror the question flow:**
  - each reader is stored as raw answers plus the question-flow version it answered;
  - answers are turned into a brief the same way the app does;
  - a changed flow means replaying the answers, not rewriting the readers;
  - the set is spread across every doorway and hard rule.

**Why:** a stage 8 too small to catch the margin would waste the run it exists for, and readers are cheap insurance. Grading twice is cheap (about $2 per 21 readers) and the judge's luck is about half or more of the total (59% in the passing rerun): about one pick in six flips on a second reading. Inputs shaped like production give results that carry over (Grim). Replayable answers keep the set usable as the questions change (Grim). D3c also found that today's engine's lead over plain Claude was at least 10 in both runs (+14 and +11, both ranges above zero; the bar reads the lead itself), and that the 95% range can be too narrow when only a few readers change, so a guard follows (3.27). (Grim, Dec 13.) ([eval log, Dec 13](./quality/eval-log.md))

---

### 3.27 A "real" comparison verdict is flagged fragile when few readers changed
**Decision:** Builds on 3.20. Every comparison also runs a luck check on the readers who changed: if nothing really changed, each of them was as likely to move up as down (keeping the size of their move), so how often would luck alone give a split this lopsided? When the 95% range says "real gain" or "real drop" but luck gives the split 1 time in 20 or more, the verdict **stays** and is marked **fragile**, and **counts as not yet clear**: it is regraded once (the cheaper rerun) only if a decision depends on it, otherwise left alone, so the flag never triggers runs by reflex (Grim) (`evals/judge/compare.ts`). With 5 or fewer readers changed, every "real" verdict is fragile; above that, it depends on how lopsided the split is (12 better against 6 worse is still about 1 time in 4).
- **Rejected:** turning fragile results into "can't tell yet". In simulation it caught 34% of planted drops on 21-reader tests instead of 47%, for little gain at stage 8's size. Also rejected: a fixed minimum number of changed readers, which ignores direction and size.
- **Weaknesses (documented):**
  - the flag is advice: an unflagged "real" verdict is still the range's, so false alarms overall stay at the range's 5–7% in simulation; acting only on unflagged verdicts (or rerunning fragile ones) brings it to about 1–3%;
  - the luck check is stricter than 1 in 20: unflagged false alarms ran 1–3%, below the 5% target, because few readers change and grades move in whole picks (a third of a reader's share). So a genuine change will often show as fragile, mostly on small tests: rerun or add readers rather than reading it as noise. Counting ties as half (mid-p) would loosen it; not adopted, since the flag is advice and erring cautious is cheap;
  - the simulations mostly assume each grade flips independently, which is what a regrade looks like; real reruns move together more (why whole readers are resampled). The range's excess false alarms show up mainly when few readers change; when many change, the flag rarely fires, so it matters little for comparisons against plain Claude;
  - the luck check sums each reader's change unweighted while the range pools picks; they differ only when a run returned fewer picks for someone.

**Why:** in D3c's first regrade, 4 readers moved down one pick each and nobody moved up; the range called it a real drop, and the planned rerun showed it was luck (3.26). The resampled range can come out too narrow when only a handful of readers change, because it never draws a move it didn't see. In a Dec 14 simulation of nothing-changed comparisons, the range alone called 5–7% of them real against the 5% promised; with the flag, about 1–3% were real and unflagged, and acting only on unflagged results barely changed how often real drops are caught at stage 8's size (60 readers: range alone 60%, unflagged only 57%; about 97 readers: 83% vs 80%). The Eval methods expert reproduced these rates independently. A top pro keeps the measuring stick as sharp as it is and says plainly when a result is fragile. (Grim, Dec 14.) ([progress log, Dec 14](./progress-log.md))

---

### 3.28 Held-out readers are sealed: one front door, totals only, three parts
**Decision:** Builds on 3.17 and 3.26 (plan in `docs/quality/test-readers-v2-plan.md`, frozen Dec 15).
- Every reader set is marked tuning or held-out in `evals/splits.json`; held-out set names start with `heldout-`.
- Every eval script reads sets through one front door (`evals/sets.mjs`). Held-out readers load only for a decision run on a frozen set (stage 8, a gate, a checkpoint) or the one pilot before freezing (runner only, no grades); they run whole (no hand-picked readers, no smoke on them); tools that study single readers refuse them; every run is logged with its spend; a test blocks any other way in, anywhere in the repo.
- Held-out results are read as totals and slices of 5+ readers only: no reader is named, the scorecard drops its per-doorway rows so the verdict comes from the totals, and small slices are merged so none can be worked out by subtraction. If a decision needs a per-reader read, those readers become tuning.
- Claude's project permissions block reading held-out files, results and traces, and diffs don't print them (a speed bump against accidental reads, not a vault). The mark lives in a registry (`evals/splits.json`), so frozen sets are never edited to add it.
- Each held-out reader has three parts: a card (who they are; the checks come from it), answers tied to the question-flow version, and the profile. The 21 existing readers stay as they are (a frozen set is never edited) and are converted later, as a new set, once the app's question flow exists.

**Why:** without enforcement, held-out readers get studied and scores look better than they are (sweep finding S1). Five scripts read sets their own way, so one guard wasn't enough. Claude both drafts readers and works on the engine, so the rule is enforced in code where it can be. (Grim, Dec 14–15.) ([progress log, Dec 15](./progress-log.md))

---

## 4. Defining "non-obvious"

### 4.1 Prompt v2: drop "never recommend bestsellers"
**Decision:** Softened a blanket ban on bestsellers.
**Why:** Popularity isn't the problem; defaulting to a safe pick is. ([progress log, Jul 7](./progress-log.md))

### 4.2 Prompt v3: awards aren't evidence of non-obviousness
**Decision:** Prize-winners aren't hidden gems by default.
**Why:** The model was calling *Disgrace* and *Lincoln in the Bardo* overlooked. A bigger catalog wouldn't fix it; it was a definition problem. ([progress log, Jul 10–12](./progress-log.md))

### 4.3 Prompt v4: the "first-guess" test
**Decision:** A pick fails if a well-read person would name it first for this exact request.
**Why:** v3 was dodged through other kinds of fame. This targets the real failure and still allows a decorated book nobody would guess. ([eval log, Aug 2](./quality/eval-log.md))

### 4.4 No invented reception claims
**Decision:** The model can't assert a book's fame or obscurity unless it's confident.
**Why:** It called *Say Nothing*, one of the decade's most decorated books, "overshadowed." A rule against one bias had taught it to write false disclaimers. ([eval log, Aug 2](./quality/eval-log.md))

### 4.5 North star reframe
**Decision:** The goal is the most interesting and relevant books for this reader: authentically intriguing, familiar or not (the "wow" reaction). Obscurity is one possible angle, not a requirement. The guard is against the generic: the predictable, first-thing-you'd-think-of pick. The three picks are deliberately varied (for example familiar-but-fresh, discovery, wildcard), all within the mood and feeling the reader asked for; relevance is weighed but doesn't decide alone. This reframes Flag A (`spec.md` §7) from mainstream picks to generic, predictable ones, and moves the rubric's non-obviousness dimension toward intrigue.
**Why:** The early "obscure" direction biased the engine; readers want intrigue, not rarity. ([progress log, Oct 17](./progress-log.md))

---

## 5. Grounding: real books only

### 5.1 Use a real catalog, not the model's memory
**Decision:** Retrieve real candidates from an external catalog.
**Why:** The same few titles recurred across very different inputs, and two rounds of prompt changes didn't fix it. ([spec §5](./product/spec.md))

### 5.2 Retrieval is a tool, not prompt text
**Decision:** A `search_books` tool the model calls, built on a reusable tools pattern.
**Why:** Keeps the prompt about taste, lets the model re-search when results are thin, and makes future tools plug-in. ([spec §5a](./product/spec.md))

### 5.3 Shuffle and strip ranking data
**Decision:** Randomize candidate order and remove scores before the model sees them.
**Why:** Models favor earlier items, so the catalog's ranking would re-import its popularity bias. ([spec §5b](./product/spec.md))

### 5.4 No cap on pool size
**Decision:** Don't limit how many candidates the model sees.
**Why:** Cost is trivial at this scale, the shuffle handles dilution, and capping works against breadth. ([spec §5b](./product/spec.md))

### 5.5 End the search loop structurally
**Decision:** After three searches, the tool is removed from the request.
**Why:** An instruction to stop can be ignored; a missing tool can't. ([progress log, Aug 1](./progress-log.md))

### 5.6 No fallback to memory, enforced in code
**Decision:** Code checks every pick against the retrieved pools; misses retry up to 3 times, then return a clean error.
**Why:** A test returned 2 of 3 picks from outside the pool. The rule had only been implied. A thin pool now errors instead of giving a weak answer, by choice. ([progress log, Sep 20](./progress-log.md))

### 5.7 When the guardrail broke the product
**Decision:** The pick check got its own accent- and subtitle-tolerant matching, separate from the merge.
**Why:** It falsely rejected 5 legitimate picks (accent encoding, marketing subtitles) and failed one fully grounded request. ([eval log, Sep 20](./quality/eval-log.md))

### 5.8 Hide each candidate's catalog from the model
**Decision:** The model no longer sees which catalog a candidate came from.
**Why:** Showing it broke the rule that the model sees only title, author, and subjects. Removing it was safe: grounding and logging read the internal record. Subject formats still differ between the catalogs, but the evidence doesn't justify normalizing them. ([eval log, Sep 29](./quality/eval-log.md))

---

## 6. Retrieval: where candidates come from

### 6.1 Diagnose before switching
**Decision:** Log each pool's contents before changing retrieval.
**Why:** My hypothesis (similar queries cause repeats) was wrong. The real cause: Open Library's subject lists are nearly static and supplied 99–100% of pools. ([eval log, Aug 3–4](./quality/eval-log.md))

### 6.2 Treat clustering as a tendency, not a list of offenders
**Decision:** Stop chasing individual repeated titles.
**Why:** Identical runs showed the same clustering rate with different titles. Blocking books would just surface new ones. ([eval log, Aug 2](./quality/eval-log.md))

### 6.3 Stop relying on free-text search, across three providers
**Decision:** Stop tuning free-text search and shift the retrieval burden to subject lists and Hardcover tags. Open Library's search call still runs but contributes very little.
**Why:** It matches words, not taste. "cult novel" returned *1984* and a *Batman* comic, and longer queries collapse to zero hits. Google Books and Hardcover search failed the same way. ([progress log, Aug 4–6](./progress-log.md))

### 6.4 Two sources with different jobs
**Decision:** Open Library for breadth, Hardcover's reader tags for taste.
**Why:** A tag-based pull showed no clustering around famous titles, unlike every search engine tested. ([progress log, Aug 5](./progress-log.md))

### 6.5 Supplement, don't filter or re-rank
**Decision:** Hardcover adds candidates to the pool. Duplicates match exactly on title plus author.
**Why:** Re-ranking can't create diversity that was never retrieved. Tested first: Hardcover added 26–28 new books per request. ([progress log, Aug 15](./progress-log.md))

### 6.6 Multi-subject search for richness; relevant overlap is fine
**Decision:** Search several subjects per request, and accept overlap between users.
**Why:** It grew pools ~96% but left 56.6% overlap. The rubric says relevant repeats are fine, and the overlap didn't reach final picks. ([progress log, Aug 19–20](./progress-log.md))

### 6.7 Source split is an estimate, not a target
**Decision:** Keep the ~87/13 split instead of my ~75/25 guess.
**Why:** The gap is structural. Loosening quality filters to hit a made-up number would trade relevance for vanity. ([progress log, Aug 20](./progress-log.md))

### 6.8 Don't test on a known-bad foundation
**Decision:** Paused the first merge run when I found its prerequisite was never built.
**Why:** Results on a pool I knew was too narrow would mislead. ([progress log, Aug 16](./progress-log.md))

### 6.9 Keep today's table-setting
**Decision:** The engine keeps building its candidate table as it does today. I tested three alternatives: the AI proposes the table (run 1), a hybrid of today's table plus AI suggestions (run 2), and code-enforced canon dampening with or without a discovery slot (run 3). None was adopted. I'll revisit with real-reader data (hit rate by source). Principle: relevance first. Don't force less-known picks when the best fits are popular.
**Why:** None of the three clearly beat today's engine on intrigue, and all were slower or costlier. The canon on the table mostly doesn't reach the picks. ([eval log, Oct 18 and Oct 20](./quality/eval-log.md))

### 6.10 The engine is iterative
**Decision:** Today's engine is the current version, not the final one. Every change is measured with the trace, tested blind against the current version on the eval set, and kept only if it wins. The experiment scripts on `experiment/table-setting` can be reused for this. Once the engine is live, real-reader data drives what to try next: 👍/👎, "Find this book" taps, already-read, fail-path use and hit rate by source. Speed and output quality come first, then boosting books that land and retesting AI suggestions or new sources.
**Why:** Run 3 showed that ideas which sound better don't reliably beat today's engine, so a change has to prove itself. Real readers are the only test of whether picks actually land. ([progress log, Oct 20](./progress-log.md))

### 6.11 Open Library subject lists are cached for 24 hours
**Decision:** Subject-list fetches are cached for a day (Next's fetch cache, `next: { revalidate: 86400 }`). Free-text search isn't cached. Every Open Library call times out at 5s, and the Hardcover pool is dropped if it isn't back within 5s, so a slow catalog can't hold up a request. Rejected: caching the Hardcover pool, and folding tag picking into the search-term call.
**Why:** Subject lists are nearly static (6.1), and the same subjects come up again and again across readers. Cached subjects came back in 8–12ms. Hardcover is never what the request is waiting on, so caching it saves nothing, and merging the two calls saves about nothing while changing the tags and searches. ([eval log, Oct 22](./quality/eval-log.md))

### 6.12 The table keeps its full breadth
**Decision:** The selector keeps seeing each subject list's top 100. Speed has to come from elsewhere. Adding deeper pages (results 101–200) is a quality experiment for later, not a speed lever.
**Why:** Sampling 40 of each top 100 halved the table and saved only about 2s. The version that mixed in deeper pages wasn't faster, but it won the blind read 4 of 6. ([eval log, Oct 21](./quality/eval-log.md))

### 6.13 Shortlist, then choose with descriptions (round 1, to be proven)
**Decision:** Round 1 of the selection work tests two versions behind one setting against the baseline: **B**, a selection prompt rewritten for the taste profile (hard rules never broken, strong preferences in every pick, weighed preferences covered across the set, one search per must, surprise only when the reader leans surprising, decision 2.24); and **C**, the same prompt with a first cut of about 30 books (a setting) followed by a final choice that also sees each finalist's catalog description and Hardcover moods. Still never popularity, scores, catalog source or IDs. The pool stays as broad as today (6.12). The test also logs the 30 finalists to measure whether good books are cut too early. The rule "the model sees only title, author and subjects" changes only if C wins; the losing version's code is then removed. Next rounds, each measured on its own: smarter search (a mood dictionary mapping our mood words to Hardcover moods and Open Library subjects; loved-book seeds), then reserves (choose 5, show 3).
**Why:** Most remaining card errors sit on picks that don't fit the reader (57% relevant vs 82%), because the picker can't see what a book is like (eval log, Nov 8). Professional recommenders give the final ranking step the richest information; ours had the thinnest. 30 rather than 10: lookups run in parallel, so the wider cut costs about the same wait and gives a good book cut on thin data a second look. Descriptions for the whole pool were rejected: hundreds of lookups per request, and partial coverage would bias the first cut toward described books. Built and tested as two versions, not one bundle, so each part's effect is known. ([progress log, Nov 9](./progress-log.md))

### 6.14 Our own book index: the engine's backbone, designed in depth before it's built
**Decision:** Every book the engine sees gets stored ahead of time in one database (shared with PR 6's data store; Neon's free Postgres tier is the first candidate, with pgvector for search by meaning). Two layers: collected catalog data (Open Library bulk downloads, Hardcover, Google Books, each within its terms; covers stay out) and what we add on top (model-written appeal tags such as mood, pace, tone and style; meaning vectors; later, reader signals such as saves, finishes and rankings). Built in stages: the books the engine already meets first (about 5,000–30,000, roughly $10–30 once in batch), then new books nightly. Priority moved up on Nov 10, ahead of more prompt work, but it gets a dedicated in-depth design session first: Grim wants it effective, flexible and valuable as the backbone of the app.
**Why:** Gains have come from information, not instructions (eval log, Nov 10). Version C's idea (choosing with descriptions and moods) failed only because records were fetched while the reader waited; stored records make it instant and also let the judge verify picks. The index is valuable beyond this app, and reader signals make it harder to copy over time. ([progress log, Nov 10](./progress-log.md))

### 6.16 Round 1 outcome: today's prompt stays; B and C kept behind the setting
**Decision:** The default selection stays `current`. Version B (the profile prompt) did not clear the bar: modestly better relevance and cards, even on preferences, slower, and a 5–3 per-reader split that regression to the mean explains as well. Version C is parked until the book index exists, since fetching 30 finalists' records per request took 2–4 minutes and mostly timed out. Both stay behind `ENGINE_SELECTION` until Grim decides whether to remove them; B's ideas (loved-book handling, firmness wording) can be retested later as small changes under decision 3.15. Round 2 as first planned (a mood dictionary on today's search) is replaced by the book index (6.14), with the mood dictionary and loved-book seeds built on top of it. *Update, Nov 30:* B and C stay behind the setting until index stage 12 switches over, then are removed with the old search path (Grim). They aren't the eval control; `current` is (6.21).
**Why:** Eval log, Nov 10. ([eval log, Nov 10](./quality/eval-log.md))

### 6.15 Searches per turn are capped in code, as a setting
**Decision:** The search loop runs at most `ENGINE_SEARCHES_PER_ROUND` searches (default 3) per turn; extra searches get a short "skipped" answer. With 3 turns, an attempt can still make up to 9 searches. The prompt states the same number the setting enforces. The round 1 prompt now asks for "a few well-chosen searches, usually two or three", and version C's first cut gets 16,000 output tokens instead of 8,000. Applies to every version; today's version rarely makes more than 2 searches, so its behaviour is unchanged in practice.
**Why:** On Nov 9 the round 1 prompt led to about 12 searches per attempt for a detailed reader: thousands of books read, attempts cut off, 5-minute requests and $0.42–0.44 readers. Rules the model must follow are enforced in code, as with grounding and length. 3 matches what today's engine uses and the Oct 21 finding that halving the pool didn't hurt picks; it's a setting so the data can move it. ([eval log, Nov 9](./quality/eval-log.md))

### 6.17 Book records: works and editions, three layers, our own IDs
**Decision:** The index stores works and their editions, like library catalogs. Each record has three layers: collected (each source's data as received), merged (the clean view the engine and judge read) and ours (tags and meaning data, with the model and vocabulary version that made them). Every book has our own ID linked to outside IDs; authors are their own records; old source IDs are kept as pointers. Records carry a form and an audience label, with a one-way safety rule: children's requests get only positively-labelled children's books, adults never get them, and unknown counts as adult. Content notes, availability and popularity are reserved slots, not filled for v0.
**Why:** Designed once for the whole product (collection, rankings, stats, premium) so nothing needs rebuilding, while v0 fills only what it uses. Keeping source data raw lets us re-merge and backfill later. ([book index design](./engineering/book-index-design.md); [progress log, Nov 16](./progress-log.md))

### 6.18 Index sources: Open Library as the backbone, Hardcover as enrichment, Google Books out
**Decision:** The index is built from Open Library's free monthly download (CC0), not its live API. Hardcover adds moods and descriptions. Wikidata comes later for ID links, clean facts and awards. Google Books stays out of the index: its terms forbid charging users without Google's permission, and premium is planned. This changes decision 6.14, which listed it. Goodreads' catalog and the academic-only UCSD dataset are out; a reader's own Goodreads export is a must-have import after v0. Before any paid feature we ask Hardcover about using moods and host covers ourselves.
**Why:** Each source's terms were read on Nov 16 instead of assumed. Hardcover's rules separate free projects from paid ones, so v0 is fine but premium needs their answer. Hardcover's own policies page couldn't be read from the session; the paid-app points rest on a third-party summary and should be confirmed. ([book index design](./engineering/book-index-design.md); [progress log, Nov 16](./progress-log.md))

### 6.19 One shared tag vocabulary, with three sources of evidence
**Decision:** The question flow and the book tags use one word list, kept as a versioned data file and changed only through pull requests; a check fails if a question-flow option has no tag or the reverse. Fixed-choice traits take the taste profile's words; mood gets a fuller list built from what readers say, checked against established mood lists and extended by testing. Tags come from three sources: model tags (v0), Hardcover moods as a second opinion (v0), and reader tags (after v0), each kept as evidence, with readers outweighing the model once there are enough. Our tags must be able to replace Hardcover's moods entirely.
**Why:** Mood is the strongest preference and mapped worst, because readers answered in our words and books were tagged in Hardcover's. One vocabulary removes the translation step, and owning the tags removes the dependency on Hardcover's terms. ([book index design](./engineering/book-index-design.md); [progress log, Nov 16](./progress-log.md))

### 6.20 Search by meaning sits alongside tags
**Decision:** Each book's description is stored as a meaning vector in the same Postgres database (pgvector). Tags handle the fixed choices; search by meaning handles free-typed moods, ingredients and settings. It adds one AI job (an embedding model) to the gateway, chosen by a small test. Picks still come only from our pool.
**Why:** Open traits can't all be fixed tags, and matching on meaning has no fame bias, which is the engine's core problem. ([book index design](./engineering/book-index-design.md); [progress log, Nov 16](./progress-log.md))

### 6.21 The index is the pool, with no live-search fallback in v0
**Decision:** The book index is the engine's candidate pool. v0 has no live-search fallback: when too few books fit, the reader gets the existing "not enough books" message and the gap is logged as a failed request. The not-enough-books rate is tracked in evals and the friend test, against a trigger set in advance: above about 5%, fill the index's gaps first; consider a fallback only if gaps keep appearing. Today's live-search engine stays behind its setting as the eval control until the index wins, then it's removed. The eval judge never sees our own tags.
**Why:** A fallback means keeping two ways of finding books, blends what evals measure so the index's effect can't be seen, hides gaps, and gives fallback picks thin records and weaker cards; logged gaps instead tell us exactly which books to add (Grim agreed, Nov 17, wary of growing v0 scope). A judge that saw our tags would approve picks made from wrong tags, so the index would grade itself. ([book index design](./engineering/book-index-design.md); [progress log, Nov 17](./progress-log.md))

### 6.22 Postgres for the index and reader data, hosted on Neon
**Decision:** The database engine is Postgres; v0 is hosted on Neon's free plan. Supabase, Prisma Postgres and AWS Aurora were compared on Nov 20 using each host's pricing page and docs; SQLite-based, MySQL-based, document databases, dedicated vector databases and search engines were ruled out as categories. The app reaches the database only through contracts and uses standard Postgres only; Neon-only features (such as branching) are for development and testing, never the app's runtime path. No bake-off, but Neon's wake-up and query speed from Vercel are measured in the 500-book pilot.
**Why:** Engine and host are separate choices: the engine (linked tables, pgvector, keyword search, flexible fields, roles) is what's expensive to change, while moving between Postgres hosts is one export and one import. Neon fits v0, never bills by surprise, has usage-based pricing that suits bursty use, and upgrades without migrating. Supabase's free plan pauses after a week idle until restarted by hand; Prisma's has no free backups and doesn't say what happens at its limit; Aurora's credits expire within 12 months. ([book index design](./engineering/book-index-design.md); [progress log, Nov 20](./progress-log.md))

### 6.23 Covers: found once at build time, every source recorded, files in file storage
**Decision:** Covers are found once while building the index (Open Library, then Hardcover, then Google Books; stand-ins rejected) and saved in the book record, with where each came from (source, publisher, date, terms, check result, visibility). Books with no real cover are flagged. Image files live in file storage, not the database; the database keeps the records. The cover section of the record is designed for every stage of the roadmap: links, our own copies, variants, licensed high-res.
**Why:** No reader waits on a cover search, and every card is consistent. Recorded sources make the kill switch and any takedown a one-line action. Open Library's Covers API is meant for display on public sites, not bulk download or a high-traffic backend, so our own copies come from its bulk files. Storing images in Postgres would break Neon's size and transfer limits and skip fast delivery. ([book index design](./engineering/book-index-design.md); [progress log, Nov 20](./progress-log.md))

### 6.24 Variants: one registry, recorded recipes, files never overwritten; enhanced covers in v0
**Decision:** Every generated cover or card variant is registered in the database with its recipe (engine or provider, model and version, prompt as a versioned file in the repo, settings, input cover, code version, date, approval, cost). Files are never overwritten; an improved version is a new file and a new version. v0 uses enhanced covers (the reveal-book study's cover enhancer test, already in v0 scope), so v0 needs file storage and the bulk cover download, after Part 7 fixes the book list. Rarity variants wait for the card bank, after v0. Whether to enhance the whole index ahead of time or books as first recommended is decided by the enhancer test.
**Why:** Grim's direction (Nov 20): variants are central to the app's appeal, so everyone must get the same card, and design engines will change, so how each card was made must be recorded to reference or recreate it. AI tools don't always reproduce exactly, so the saved file is the source of truth. Enhanced covers are a big part of the proof of concept and the feedback wanted. ([book index design](./engineering/book-index-design.md); [progress log, Nov 20](./progress-log.md))

### 6.25 Code builds the shortlist from the index; the model only chooses
**Decision:** One query to the index builds a shortlist of about 40 books, replacing the model's search rounds and the Hardcover tag-mapping call. Hard answers filter (unknown facts mean the book is left out); mood is scored heavily and "standalone" filters; weighed answers add points; loved books seed search by meaning. Tag and keyword matching and search by meaning are combined with reciprocal rank fusion. Variety: the best 25 plus 15 at random from the next 150, at most 2 per author, one per series, shuffled. Under 3 books gives "not enough books"; 3–19 is logged as a thin shortlist. Randomness uses a fixed seed in evals. Fame is a hidden number, never shown to the model and not used to rank in v0, only measured. Every number lives in one settings file; the recipe sits behind a shortlist contract and is versioned on each recommendation; it can run with no profile. 40 is a starting value, tuned with the shortlist check.
**Why:** The model's search rounds are the likely main cost in time, and code filtering is exact where the model is not. The taste profile's firmness levels map directly onto filter, score and context. Measuring fame before acting on it answers the open question of whether tag relevance still favours popular books. ([book index design, Part 6](./engineering/book-index-design.md); [progress log, Nov 22](./progress-log.md))

### 6.26 The model's view and the judge's view are separate allow-lists, enforced by a test
**Decision:** The model sees a per-request number, title, author, publication year, form, subjects without bestseller-list or award entries, our tags and our summary; never popularity, ratings, reader counts, awards, catalog source, real IDs, scores, rank, tag confidence or raw blurbs. The judge sees the reader's profile and each pick's source facts (raw description, source subjects, page count, form, audience), never our tags or summaries; both sides of a comparison get identical records. Each view is one file (`lib/engine/`, `evals/judge/`); a "never" test fails if a forbidden field appears; changing a view needs a decision entry and an eval. The model picks by number. Tags, then the summary, are added one step at a time and kept only if they help. This replaces the "title, author and subjects only" rule once each step passes.
**Why:** A list in a file, checked by a test, can't drift the way a habit can. Our build-time summary avoids the fame signals and manipulative text in blurbs. A judge that saw our tags would approve picks made from wrong tags. Picking by number removes mistyped picks and their retries. ([book index design, Part 6](./engineering/book-index-design.md); [progress log, Nov 22](./progress-log.md))

### 6.27 Speed is measured as readers feel it; no fixed 30-second goal
**Decision:** The fixed 30-second goal is retired. Speed is measured as time to first card and time to all three, median and slowest 1 in 10, with targets set from one trace and the pilot. Provisional per-step budget: shortlist under 0.5s, card lookups under 0.2s. Card text is split: book-level text from the build-time summary, only the personal line written live. Prompt caching, a timeout per step, and waking the database at the start of the question flow only if the pilot shows it matters.
**Why:** A total set before the index exists is arbitrary (Grim, Nov 22). Readers feel the first card and the worst cases, not an average. The book-level text doesn't depend on the reader, so writing it once is faster and keeps the honest-cards rule. ([book index design, Part 6](./engineering/book-index-design.md); [progress log, Nov 22](./progress-log.md))

### 6.28 The v0 starter set: about 10,000 books, chosen for coverage from an allow-list of forms
**Decision:** The target size is a setting, starting at about 10,000 books. Gate 2 sets the real number from the pilot's measured size and cost per book (it may go lower or higher), and coverage minimums come before total count. About 20% more candidates than the target are selected from the Open Library download, tagged, and trimmed to the books that best fill the coverage grid. The grid is category × audience × length × mood × published era, with at least about 30 books per square; every square is filled first, then depth is added where readers are likely to ask most. Forms are an allow-list: novels, novellas, short-story collections, narrative nonfiction, memoir and biography, essays. Poetry, graphic novels and plays are out of v0; everything else is out by default. Quality bar: a real description, an English edition (translations welcome), a known page count, a known author, a real publisher; reprint mills and spam filtered out. Caps: 5 books per author, first book only for a series. No fame percentages: fame is measured in the pilot and corrected only if the set leans heavily famous. Selection is a versioned script with a fixed seed ("starter set v1"). The order is a ~50-book dry run, then the 500-book pilot (Gate 2), then the full set. Past eval candidate pools are not used as a seed.
**Why:** An allow-list keeps out the endless odd categories (reference works, textbooks, planners) that an exclusion list would miss. Coverage matters most: every answer a reader can give needs enough books behind it, and publication era is a question readers answer. Fame quotas would be arbitrary and could pigeonhole the set, and measuring first matches how fame is handled in the engine (6.25). Seeding from eval pools would make the index flatter our own tests. Starting small proves the process cheaply before spending on the full build, and the size stays flexible because 10,000 is an estimate until the pilot measures real sizes (Grim, Nov 23). ([book index design, Part 7](./engineering/book-index-design.md); [progress log, Nov 23](./progress-log.md))

### 6.29 A temporary model-call failure retries that one call once; every outside call has a time limit
**Decision:** Each streamed model call (the search loop's turns and version C's final choice) has two limits: 30 seconds of silence (no data at all), and 120 seconds in total. A temporary failure retries that one call once, keeping the searches already done. Temporary failures are a dropped connection, a stall, an unreadable stream, an error event mid-answer, or an error reply that is temporary by Anthropic's rules: its `x-should-retry` header decides when present, otherwise rate limits (429), timeouts (408), conflicts (409) and server faults (5xx, including 529 overloaded). The retry waits 1 second, or as long as Anthropic's `retry-after` header asks if that's longer. A requested wait over 10 seconds isn't worth sitting through, so the call fails at once instead. A spend-cap 429 (`enforced_spend_limit_reached`) keeps failing until access resumes, so it's never retried. Anthropic's request ID is logged with every failure, for its support team. The retry happens only if less than 150 seconds of the request have passed, so the retried call itself ends within Vercel's 300-second limit. The steps after it don't share a time budget yet; a whole-request deadline is a follow-up. Version C's long search turn may pass 120s; it gets a longer limit if C is run again. A request Anthropic rejects as wrong (a malformed request, a missing key, a spend limit we set ourselves) is never retried. A failure that remains ends in the usual clean `upstream_error`. Picks from a failed try are thrown away, and stop before their paid card-writing step. The route also gets a safety net: any unexpected failure in our own code returns `{ error: { code: "internal_error", message } }` instead of the framework's error page. The Hardcover tag-mapping call and the Hardcover pool fetch stop at the engine's existing 5-second Hardcover deadline (one clock for the whole pre-fetch), and a timeout is logged once, as a timeout.
**Why:** The baseline review (Nov 23, findings 1 and 2) found that a dropped connection crashed the request with a non-JSON error and stopped eval runs, and that a stalled call could hang for up to 5 minutes. This replaces the earlier rule that model-call failures are never retried. Retrying just the failed call fixes a momentary blip for the reader at the cost of one call, where rerunning the whole recommendation would cost about 3× as much and add ~35 seconds. Anthropic's own client libraries follow the same rules (its errors page tells code without them to do the same), with one deliberate difference: they don't retry an error event mid-answer, and we do, because our retry throws away whatever that try had started. An independent reliability review against Anthropic's docs and the AWS and Google SRE guidance (Nov 29) found the design sound for a small private preview. Exponential backoff with jitter and a retry budget only matter at scale; honouring Anthropic's retry advice was the one gap, and it is closed. A silence limit is the standard way to catch a stalled stream fast, and the total limit is a backstop. The limits are starting values, to be checked against the engine trace. (Grim, Nov 29: go with what a top professional would do.) ([progress log, Nov 29](./progress-log.md); [baseline review](./quality/baseline-review-2026-11.md))

### 6.30 At most 4 subjects per search, as a setting; the cap stays
**Decision:** Each `search_books` call looks up at most 4 different subjects (`ENGINE_SUBJECTS_PER_SEARCH`, 1–10). Code removes repeats and unusable subjects, keeps the first 4, cuts the search text to 200 characters, and tells the model which subjects weren't searched. Like the search cap (6.15), it's a cap, not a target: change the setting, never remove the cap.
**Why:** The search cap limits searches, not subjects. Each subject is its own Open Library request returning up to 100 books, all fed to the next model call, so a model or reader text that listed dozens could fan out into dozens of requests, a large bill and an overflowing prompt (sweep S3). Logs show at most 3 subjects used, so 4 changes nothing today. Comparing 3, 4 or 5 subjects wasn't worth a paid run: the book index replaces this search at stage 12. Revisit if the logs show searches hitting the cap (Grim, Dec 1 and Dec 5). ([sweep register, S3](./quality/sweep-2026-12.md); [progress log, Dec 5](./progress-log.md))

### 6.31 Tag vocabulary v0.2: 60 moods to be trimmed by a trial, tagged with names hidden, 80% to pass
**Decision:** The first shared vocabulary has 60 moods in 11 families and the taste profile's own values for pace, people or plot, style, think or escape, and ending. Each mood has a meaning, a made-up example and a near miss, and a reader's word maps to exactly one tag. A book gets up to 5 moods with a strength (hint, clear, strong); a trait the record doesn't show is "can't tell"; ending tags are for matching only. The AI tags from the description and subjects with the title and author hidden. An 80-book trial decides whether it works (Gate 1): in Grim's blind review of 20 books, at least 80% of the AI's moods must fit, with no word from outside the list and no hidden instruction obeyed. Beating Hardcover isn't required. The cheaper model's words (Haiku 5.5) go into the same blind review; if it scores under 80% or really lower than Sonnet, open-weight models are tried on the same books. Grim's marks are kept as an answer sheet for scoring later models. A stronger AI model marks the same books after him as a second opinion: it never counts towards Gate 1, and is relied on later only if it matches him. Clearer meanings for *curious* and *informative* (v0.3) were tried on the practice books on Dec 26, missed the bars set beforehand and were dropped, so the trial runs on v0.2 ([plan](./quality/tag-vocabulary-plan.md), "Rerun result"). The first blind review (Dec 27) didn't count, and the retake's page is shorter, with checked wrong words; both bars are unchanged (same plan, "Review 1"). **Result: missed, and changed by 6.32.**
**Why:** The list starts generous because cutting a weak word is easy and a word we never tried is never missed (Grim, Dec 21). The first draft was built for fiction; Grim asked for "informative or eye-opening", and librarians' lists showed the same gap. Names are hidden so famous books don't get richer tags from the model's memory. 80% leaves about 32 fitting books in a 40-book shortlist. Hardcover's words are broad, and broad words are easier to get right, so racing it would punish a more specific list. Grim wants the review to pass, so planted wrong words must mostly be turned away or it doesn't count. Comparing the cheaper model with Sonnet alone would measure agreement, not quality, and Grim wants quality at the lowest price tested before the app scales. An AI reviewer that matches him can check the 500-book pilot, which he can't read by hand. ([plan](./quality/tag-vocabulary-plan.md); [progress log, Dec 22](./progress-log.md))

### 6.32 Mood tags go ahead after a narrow Gate 1 miss, weighted by strength
**Decision:** Gate 1 was missed: 77% of Sonnet's moods fit in Grim's blind review, under the 80% needed (likely range 65% to 88%). It stays recorded as a miss, and Grim chose to go ahead rather than run the second round 6.31 planned. Every mood is stored with its strength, and matching weighs strong, clear and hint differently; the weights are set by testing at the matching stage, not now. Haiku 5.5 tags the books for now (76%, too close to Sonnet to tell), and no open-weight model is tried for tagging. The database (index stage 3) is next. The 20 sealed books are kept for one more check at the 500-book pilot, before all 12,000 or so are tagged.
**Why:** Grim sees it as a proof of concept that works most of the time, and mood tags need to be roughly right, not exact. At 77% instead of 80%, about 31 of a 40-book mood shortlist fit instead of 32. Being wrong is cheap: retagging everything on Haiku costs about $3. Hints fit less often than clear or strong words: 56% against 86% for Haiku, and 67% against 82% for Sonnet, where the gap could still be luck. Lesser-known books scored as well as famous ones (77% and 76%). And one person's marks on 20 books can't separate 77% from 80%: on a second pass with a stricter wording, 22 of 108 words he had answered both times moved from Fits to Doesn't (17 of them the models' own), and none moved back. Open-weight models were for finding a cheaper stand-in for Sonnet, and Haiku already is one.
**What would change it:** a poor result at the 500-book pilot, or stage 8 showing tags don't improve picks. The risk accepted: the true figure could be as low as 65%, and weighting by strength is untested. ([plan](./quality/tag-vocabulary-plan.md), "Gate 1 result"; [progress log, Dec 27](./progress-log.md))

### 6.33 Books side of the database first; the reader side waits for screens that save something
**Decision:** Index stage 3 is split. The books side is built now; the reader side becomes its own PR once the question flow and feedback screens have something to save, and before any friend uses the app. Its rules (10.8, 10.10) don't change. The November design gains: a strength on every mood, a place for the AI's book summary, and a record of which model, instructions, word list and source texts made each set of tags, with older sets kept. Every ID we give a book goes on a permanent list, kept apart from the book's facts and never deleted from; a rebuild puts the list back first, so every book keeps its ID even after gaining an outside ID or being merged. Covers we've taken down are on a permanent list too. A lookalike (same main title and author surname) is held for a check, never merged automatically. One command takes a source out completely, tags made from its text included (6.34 later made that part optional); only our own IDs, and any note that one of its covers must stay hidden, remain. Tests run on a real Postgres in memory instead of a hand-written stand-in.
**Why:** Nothing would use reader tables yet and much of that side is undecided (Grim, Dec 28). Most mistakes on the books side are cheap, since it can be rebuilt from saved files; IDs aren't, because readers' history will point at them. Hardcover's data may need permission once the app charges (6.18), and tags written from its descriptions are partly its data. A hand-written stand-in proves the stand-in works; an in-memory Postgres runs the SQL that will really run, permissions included. ([book index design](./engineering/book-index-design.md), Part 5; [progress log, Dec 28](./progress-log.md))

### 6.34 A separate AI call fills in the facts the catalogs leave out
**Decision:** While loading, each book gets one small AI call, apart from the mood tagger, that records fiction or nonfiction, form, age group, setting and up to five key ingredients, or "can't tell". Catalog facts always win; the AI's answers are used only where the catalogs are silent, marked as ours and unsure, and kept with what made them. They can keep a book out of the index (poetry, children's). A category only the AI supplied may be used to filter once it agrees with the catalogs at least 95% of the time, with the answer hidden from it. The eval judge never treats these answers as facts, so 3.9 stands. The mood tagger and its limit of five moods don't change. **Taking out a catalog now keeps our own work by default:** its text, labels, page counts and covers go, while the moods, summaries and facts our AI wrote stay, still marked with what they were made from. Removing those too becomes a stricter setting, for when we're told to. This changes 6.33, where they always went.
**Why:** Readers' answers filter on category and age group, but of 80 real books the catalogs stated the first for 64 and a young audience for 7; a book with an unknown is left out, so good books could never be picked. A separate call leaves the tagger exactly as it was tested at Gate 1. Tagging costs about $3 for 12,000 books, and this should cost about the same (Grim agreed, Dec 29). Our tags and facts are our own description of a book, not a copy of the catalog's text, and Hardcover's API page claims no copyright over its data (read Dec 29), so deleting them by reflex would throw away our main asset (Grim, Dec 29). A summary is closer to the text it came from. A lawyer confirms all of this before any paid feature. ([stage 4 plan](./engineering/index-stage-4-plan.md); [progress log, Dec 29](./progress-log.md))
**What would change it:** missing the 95% at 50 or 500 books, or a hand check showing the age groups can't be trusted.

---

## 7. Hardcover: using reader tags as a taste signal

### 7.1 Audit tag data before trusting it
**Decision:** Use genre/mood/trope tags; exclude review-form answers and shelf labels. 153 of 190 common tags kept.
**Why:** The top "tags" were a fixed review form. Book-level data made them look organic; reader-level data showed one pick per reader. ([progress log, Aug 6–13](./progress-log.md))

### 7.2 Rank by taste match, not popularity
**Decision:** Rank Hardcover results by tags matched, then shuffle. Reader count only breaks merge ties.
**Why:** Sorting by readers returned *1984* and *The Hobbit* for unrelated tag sets. ([progress log, Aug 15–16](./progress-log.md))

### 7.3 A wider pool with a quality floor
**Decision:** 30 candidates, each matching at least 2 chosen tags.
**Why:** Widening added variety, but single-tag matches drifted off-genre. The floor came from real score data, not a guess. ([progress log, Aug 20](./progress-log.md))

### 7.4 Hardcover is a fixed lookup, not a model tool
**Decision:** Fetch Hardcover once per request; Open Library stays model-driven.
**Why:** Narrow exact tag matching suits one predictable fetch. The asymmetry is intentional. ([progress log, Aug 19](./progress-log.md))

### 7.5 Tag selection can't see tag popularity
**Decision:** The tag selector sees names only, shuffled, never usage counts.
**Why:** Seeing counts would pull it toward popular tags. Preventing it structurally beats instructing against it. ([progress log, Aug 20](./progress-log.md))

### 7.6 Hardcover failures degrade silently
**Decision:** If Hardcover fails, continue with Open Library only and log it on the backend.
**Why:** It's a beta API. A secondary source should never take down the product. ([progress log, Aug 27](./progress-log.md))

### 7.7 Low Hardcover pick rate is proportional, not a bug
**Decision:** No fix.
**Why:** Nothing caps it, and at ~45% of the pool in a stress test, Hardcover books got picked. ([progress log, Sep 17](./progress-log.md))

### 7.8 Rejected: more tags per request
**Decision:** Closed after testing.
**Why:** A blind comparison showed the same fit rate (6.3% vs. 7.1%). More tags added volume, not quality. ([progress log, Sep 17](./progress-log.md))

### 7.9 Accepted limitation: the "slow burn" mix-up
**Decision:** Leave it documented, unfixed.
**Why:** One confirmed case. Hand-labeling every tag was disproportionate, and adding sample titles would reintroduce popularity bias. ([progress log, Sep 18](./progress-log.md))

### 7.10 Fill gaps with the right mechanism
**Decision:** Page count for read length; writing style deferred to v1 via reviews; appetite needs tag rarity; turn-offs need content-warning tags.
**Why:** No tags exist for those needs, and forcing tags to fit would produce bad matches. ([progress log, Aug 13–15](./progress-log.md))

---

## 8. Accuracy of what the user reads

### 8.1 Fix the wrong-book description now
**Decision:** Fix it before moving on, though it only blocked launch, not v0.
**Why:** An essay collection was described as a noir novel. Wrong descriptions break trust, and the root cause was clear: the model describes picks from memory. ([eval log, Sep 23–26](./quality/eval-log.md))

### 8.2 Look up each final pick in the catalog
**Decision:** Fetch each pick's catalog record by ID after grounding, hidden from the model.
**Why:** It gives facts to check against without changing what the model sees, and the data feeds the cards later. ([spec §5e](./product/spec.md))

### 8.3 Only check when there's hard evidence
**Decision:** A small model rewrites a description only when the catalog flags the book as criticism of its genre.
**Why:** An always-on check aced a small test set, then made accurate descriptions wrong on fresh picks. I was overfitting. Gated: 45/45 correct. ([eval log, Sep 26](./quality/eval-log.md))

### 8.4 Rejected: a bigger model for the check
**Decision:** Kept Haiku over Sonnet 5.
**Why:** Sonnet was ~4x slower and not more accurate. ([eval log, Sep 26](./quality/eval-log.md))

### 8.5 Accuracy vs. latency
**Decision:** Accept 0.4–5s of lookups, plus ~3s when a pick is flagged. Don't chase every error type.
**Why:** Maximum accuracy, but not at the cost of significant slowdown for edge cases. ([eval log, Sep 26](./quality/eval-log.md))

### 8.6 Deferred: replace or re-describe?
**Decision:** Undecided.
**Why:** An honest rewrite can reveal a pick no longer fits the request. Worth a deliberate call, not a rushed one. ([eval log, Sep 26](./quality/eval-log.md))

### 8.7 The API enforces the output shape, and only the contract leaves the server
**Decision:** The final call is held to a JSON schema with structured outputs (`output_config.format`), on every round. The response is `{ picks }` in the spec §4b shape, or `{ error: { code, message } }`. The model message, thinking, pool strings and catalog IDs stay on the server. The model writes the cleaned English `title`/`author` for display and copies the pool's strings separately (`poolTitle`/`poolAuthor`) for the grounding check. Rejected: a tool the model must call. The API won't force a tool while thinking is on, and a tool the model may skip guarantees nothing.
**Why:** The client was receiving the full model message, including thinking, and a text answer fenced in ```` ```json ```` in 4 of 6 Oct 17 traces. ([eval log, Oct 21](./quality/eval-log.md))

### 8.8 Length overflow never fails a request
**Decision:** The prompt states target lengths, and code allows slack (hook ≤ 120, angleHeading ≤ 45, why and angleText ≤ 350). An over-limit field gets one small Haiku call that shortens only that field. The result is used only if it fits and adds no new word (checked in code); otherwise the original is kept and logged. `mood` keeps its first word. Full reruns stay for real failures only: ungrounded picks, missing fields, refusals. Rejected: rerunning the final step on overflow, and trimming at a word boundary.
**Why:** With rerun-on-overflow at 110/40, case 8 failed all 3 attempts on overflows of 1–6 characters and returned a 502. ([eval log, Oct 21](./quality/eval-log.md))

### 8.9 `nonObvious` is dropped; the description check reads `why` + `angleText`
**Decision:** The output has no `nonObvious` field. Its job (why this pick isn't the reflexive one) moves to the detail screen's angle section, `angleHeading` + `angleText`, and the description check now checks `why` + `angleText`.
**Why:** The §4b contract has no slot for `nonObvious`, and the angle text carries the same claim to the reader, so it's the text that needs checking. ([eval log, Oct 21](./quality/eval-log.md))

### 8.10 Choosing and writing are separate calls
**Decision:** The selection call picks three books from the pool, with thinking on, and returns only the pool strings, a one-line fit note and a mood for each. A second call per pick, with thinking off and the same model, writes the card text. It sees the reader's taste, the pick's catalog records, the fit note and the titles of the picks before it. The card writer can't change which book was picked.
**Why:** Writing nine fields inside the thinking call made it about 8s slower than main (Oct 21). Writing to a brief doesn't need thinking, and with the catalog records in hand the card is grounded in what the book actually is. ([eval log, Oct 21 and Oct 22](./quality/eval-log.md))

### 8.11 The selection streams inside the server; the screen still gets all three picks
**Decision:** The selection call is streamed. Each pick is grounded, looked up and sent to its card writer as soon as its JSON closes, while the other picks are still arriving. The response waits for all three picks, as before. Showing the first pick on screen before the others is parked as a product decision.
**Why:** It overlaps the card writing with the rest of the selection. The gain was about 1s, not the 2–3s I expected, because the model thinks first and then writes all three picks in its last ~2s. ([eval log, Oct 22](./quality/eval-log.md))

### 8.12 The selection call assigns each pick a different mood
**Decision:** `mood` is chosen by the selection call, which sees all three picks and is told to make the moods differ. Card writers don't choose it. A repeated mood is recorded in the trace and never fails a request.
**Why:** Cards written separately repeated moods ("haunting" twice, Oct 21). The mood is the clue shown before each book is revealed, so a repeat wastes it. All 18 picks in the Oct 22 run got distinct moods within their case. ([eval log, Oct 22](./quality/eval-log.md))

---

## 9. Shipping and prioritization

### 9.1 Declare v0 done, with documented limitations
**Decision:** Engine complete for v0 on Sept 18, followed by a short wrap-up plan.
**Why:** An engine can always be tuned. Without a stopping point, the UI never starts. ([progress log, Sep 18](./progress-log.md))

### 9.2 Separate "blocks v0" from "blocks launch"
**Decision:** Classify every issue by what it blocks.
**Why:** Treating everything as urgent stalls progress; treating nothing as urgent ships broken trust. ([progress log, Sep 23](./progress-log.md))

### 9.3 A dated v0 baseline
**Decision:** Score all 11 cases as a fixed reference point.
**Why:** Future changes need something to compare against. Result: 11/11 delivered, 33/33 picks grounded. ([eval log, Sep 23](./quality/eval-log.md))

### 9.4 Don't chase what I can't measure
**Decision:** Park the popularity-in-tags question and a stress-test-only bug.
**Why:** One needs logging that doesn't exist yet; the other never reproduced in the real route. ([progress log, Sep 17](./progress-log.md))

### 9.5 Stop auditing, test the real thing
**Decision:** Switched from data auditing to testing the merge on the original problem.
**Why:** A week of input polishing hadn't tested whether the pipeline worked at all. ([progress log, Aug 13](./progress-log.md))

### 9.6 Clean the repo for a reviewer
**Decision:** Index experiment scripts, remove finished ones, fix the build.
**Why:** A portfolio repo should be navigable. The cleanup also found the app couldn't build from a fresh copy. ([scratchpad index](../experiments/README.md))

### 9.7 Plan the whole v0 flow before building any of it
**Decision:** Sketch every screen and the engine changes each needs before building. Considered and set aside: shipping a text-box-only slice first, or starting with card design alone.
**Why:** The pieces depend on each other: the read-back reuses the taste summary, swaps and reruns need the same engine change, and feedback and logs share storage. Planning end to end avoids building into a corner. ([spec §8](./product/spec.md))

### 9.8 Foundation before any UI
**Decision:** Hosting, log storage, and a spending guard come first.
**Why:** A host's request-time limit or ban on file writes could change what's possible, and a public link without a spend cap risks a surprise bill. ([spec §8](./product/spec.md))

### 9.9 Engine speed is a v0 workstream
**Decision:** Set a latency target and trim the engine to meet it, measured on the deployed setup.
**Why:** Waits of 30–120 seconds were fine while reading logs. They're a product problem once someone is watching a screen. ([spec §8](./product/spec.md))

### 9.10 Host on Vercel's free plan
**Decision:** Vercel Hobby, with the recommend route's limit set to 300 seconds.
**Why:** Netlify's 60-second limit would force a redesign, and Render/Railway cost money or sleep when idle. Vercel is built for Next.js, gives every PR a preview link, and the free plan can't run up a bill. Its non-commercial terms are fine for a portfolio project; move to Pro if this becomes a product. ([progress log, Sep 30](./progress-log.md))

### 9.11 Deploy privately first
**Decision:** All deployments stay behind Vercel login until the rate limit exists.
**Why:** The moment it deploys, the engine is a public endpoint that spends money per call. ([progress log, Sep 30](./progress-log.md))

### 9.12 A soft target of end of 2026 for v0
**Decision:** v0 aims for the end of 2026, as a soft target, with a checkpoint in early December.
**Why:** A date keeps the work moving, but quality matters more than an arbitrary deadline; the checkpoint allows a calm adjustment. ([progress log, Nov 1](./progress-log.md))


### 9.13 No fixed v0 date; checkpoints instead
**Decision:** The end-of-2026 target (9.12) is dropped. v0 ships when it feels right, with a full plan review at each checkpoint (the first in early December). A rough expectation is a friend test in February or March 2027.
**Why:** Including a design baseline and the book index makes end of 2026 unrealistic, and Grim prefers getting it right to hitting a date. ([progress log, Nov 12](./progress-log.md))

### 9.14 The book index is built in stages with four gates
**Decision:** The index is built stage by stage, one PR per stage with its own check (full order in the book index design, Part 6). Four gates stop the work for a go, adjust or stop decision against criteria written in advance: are tags worth it (after the tag test), do the numbers hold (after the 500-book pilot and a thin end-to-end run on it), does the index pick well (after the shortlist step's comparison), and did we build what we designed (a conformance checklist from the design doc, before switching over). Every stage has a definition of done (check passed, docs updated, any deviation recorded as a decision), an undo setting for engine changes, data checks in the pipeline, the previous index snapshot kept, and a time box.
**Why:** Grim wanted checkpoints that keep the build accurate to the design while allowing adjustments based on findings. The cheapest proofs come first, a thin end-to-end run surfaces integration and speed surprises early, and gates make changes deliberate rather than drift. ([book index design, Part 6](./engineering/book-index-design.md); [progress log, Nov 22](./progress-log.md))

### 9.15 The December checkpoint: scope kept, design after the app's structure, monthly checkpoints
**Decision:** Builds on 9.13. At the first checkpoint (Dec 13):
- **Scope is kept.** The two engine milestones ran past their 4-session appetites; nothing is cut, and a friend test in February or March 2027 still looks realistic.
- **The design baseline comes after the engine and the app's structure,** so the design fits what the app actually does.
- **The image bake-off moves to Next.** The index comes first; Grim sets up the image accounts once the bake-off's contents are settled.
- **The review process stays as it is.**
- **The name:** Grim currently favours Jonra; it is noted, not adopted, and the app stays "the book recommender" in the repo (1.13).
- **Checkpoints are monthly;** the next is mid-January 2027. The `CLAUDE.md` read-through was skipped this time, since the files were rebuilt Nov 30.

**Why:** Grim's calls (Dec 13). Judge work closed the same day (3.24), so the next sessions go to building the index. ([progress log, Dec 13](./progress-log.md))

---

## 10. Identity, privacy, and security

### 10.1 Build in public under a pseudonym
**Decision:** A separate GitHub identity, with email privacy on.
**Why:** Show the work publicly while keeping it separate from my real name. ([progress log, Jul 13](./progress-log.md))

### 10.2 Rewrite history to remove personal data
**Decision:** Rewrote git history twice to remove my email and a former username, then asked GitHub to purge cached copies.
**Why:** Deleting a line doesn't remove it from history. I updated all commit references in the docs in the same pass. ([progress log, Sep 28](./progress-log.md))

### 10.3 Secrets never pass through chat or terminal
**Decision:** Keys go straight into a local env file; tokens are read-only.
**Why:** AI tools confirm saves by key name only, so secrets never appear in a transcript. ([CLAUDE.md](../CLAUDE.md))

### 10.4 Cap spending at the API, not the host
**Decision:** A dedicated Console workspace with a $20 monthly limit and an alert; its key is used only by Vercel, separate from the development key.
**Why:** On Vercel's free plan, hosting can't cost anything; the real risk is model calls. A hard cap at the source is the simplest guarantee. ([progress log, Sep 30](./progress-log.md))

### 10.5 Trust basics before anyone outside sees v0
**Decision:** v0 ships with a per-visitor rate limit (around 10 recommendations a day), a basic prompt-injection guard (typed answers treated as reader data, never instructions; a length cap; narrow tools; the existing grounding and description checks) and a short privacy note. A stronger security review comes before public launch.
**Why:** Each run costs money against a capped monthly budget, so one visitor or bot could switch the app off for everyone; typed answers reach the model, so instructions hidden in them must not be obeyed. ([progress log, Nov 1](./progress-log.md))

### 10.6 Feedback is stored, anonymously
**Decision:** v0 stores thumbs up or down per pick, an optional short note, which picks were shown, and general "send feedback" messages, with no personal details.
**Why:** Feedback is the main point of v0; anything not stored is lost when the reader closes the page. ([progress log, Nov 1](./progress-log.md))

### 10.7 Local logs and traces never live in the repo
**Decision:** The app's search log, Hardcover failure log and debug traces are written to a gitignored `.local/` folder instead of tracked files in the repo. The historical `query-log.json` stays in `experiments/` as evidence.
**Why:** Once outside readers use v0, these logs can hold their answers, and the repo is public. Production logging moves to the data store (PR 6). ([progress log, Nov 1](./progress-log.md))

### 10.8 Reader data: dated events, an anonymous visitor ID, and capture-now rules
**Decision:** Reader actions are stored as dated events that are only ever added, tied to a random visitor ID kept in a cookie (no name, email, IP address or fingerprint); accounts link to it later with consent. The app reads summary tables rebuilt from events. From day one each recommendation stores what the reader actually saw (card text, cover, order), version stamps (code version, settings in effect, data version), the candidate list, and failures with their reason; internal and test traffic is flagged. v0 also gets an event dictionary, one command that deletes a visitor's data (10.10), and one tested backup restore. Added Nov 17: a correction is a new event, never an edit (a thumbs-up switched to a thumbs-down adds a "changed" event); v0 creates only the tables it writes to, and later tables attach by stable IDs; every event has a flexible field for any number of named items, and anything we're unsure we'll need is captured there now; every new column, table or flexible-field item goes through a pull request, the last with an event-dictionary entry.
**Why:** Events answer questions we haven't thought of yet (year summaries, stats, rankings), and the capture-now items can't be recovered later. Warehouses and streaming tools were ruled out as unneeded at this scale. Creating tables when first used follows the YAGNI rule at no cost to adaptability, because adding a table later touches no existing data; the flexible field covers the data nobody thought of up front, the usual surprise in data work (Grim, Nov 17). ([book index design](./engineering/book-index-design.md); [progress log, Nov 16](./progress-log.md); [Nov 17](./progress-log.md))

### 10.9 v0 feedback: thumbs, reveal-time reasons, an open box and watched sessions
**Decision:** Builds on 10.6. A thumbs-down offers optional reasons a tester can judge at the reveal ("not my mood", "doesn't sound like me", "too long or heavy"). "Already read it" is its own button with an optional follow-up (disliked / liked / loved), changed Nov 17 from a thumbs-down reason so a book read and loved isn't filed as a miss. One optional open box sits at the end for the first few versions, with a note not to include personal details; it's kept longer only if it proves useful. Three or four friends are watched using the app. Reasons are for diagnosis only in v0; they don't change tags or picks. Results are read from a plain report, not a dashboard.
**Why:** Preview testers react to the reveal; they won't have read the books, so reading-based reasons would go unused (Grim, Nov 16). "Already read it" separates a taste hit from a miss, and with few testers their words and behaviour are worth more than counts. ([book index design](./engineering/book-index-design.md); [progress log, Nov 16](./progress-log.md))

### 10.10 The delete command: owner-only, two scopes, reader data only
**Decision:** Deleting reader data is an owner-only script run with the database's admin key from Grim's machine or a Codespace; nothing in the app can trigger it, and the app's own database login can add and read but not delete. It has two scopes: a whole visitor, or one recommendation with its picks, events and typed answers. Single events are never deleted; wrong values get a correction event. It runs a dry run (row counts) before Grim confirms, never touches the book side, and logs the date and counts without content. A fresh backup follows any deletion. Self-serve deletion comes with accounts.
**Why:** Grim wants the ability to remove data, gatekept so it can't be abused. Giving the app only the access it needs ("least privilege") means a bug or attacker in the app can't erase history. Deleting a whole recommendation leaves a consistent history; pulling one event out of a sequence would not. "Never edit events" and deletion don't conflict: corrections never rewrite history, while deletion erases a person or a session entirely, for privacy. ([book index design](./engineering/book-index-design.md); [progress log, Nov 17](./progress-log.md))

### 10.11 Spend safeguards in three layers; the daily cap is set from measured cost
**Decision:** Builds on 10.4 and 10.5. Three layers: the spend limit on the production key (the hard ceiling, exists), a new daily cap across all visitors that shows a friendly "back tomorrow" message, and the per-visitor limit of about 10 a day. The daily cap is the monthly budget ÷ 30 ÷ cost per recommendation; cost per recommendation is measured from a trace first, then the budget and cap are set (about 50 a day is a placeholder).
**Why:** A cookie-based limit resets when a visitor clears cookies or switches browser, which is fine for trusted friends on a protected link, but a leaked link or a looping bug could still drain the month. The global cap stops that before the hard ceiling and fails gracefully instead of erroring, with no personal data. Sign-in brings the stronger per-reader limit before public launch. ([book index design](./engineering/book-index-design.md); [progress log, Nov 17](./progress-log.md))

### 10.12 v0 backups: saved files, set targets, a tested restore
**Decision:** v0 keeps the pipeline's output files (to rebuild without re-tagging or re-enhancing), exports reader data before the friend test and after any deletion, keeps a second copy of card files away from their main storage, and runs one restore drill before friends use the app, writing the steps as a checklist. Targets: lose no more than back to the last export; recover within a day. Reader exports are encrypted and never in the repo; keys live in a password manager. Scheduled automatic backups come later.
**Why:** Neon Free can only rewind 6 hours, enhanced covers cost money and can't always be remade exactly, and an untested backup isn't a backup. Automatic backups aren't worth building until real readers depend on the app. ([book index design](./engineering/book-index-design.md); [progress log, Nov 20](./progress-log.md))

### 10.13 A legal and IP register; covers are never altered
**Decision:** Legal and IP items live in one register, [docs/legal/register.md](./legal/register.md), separate from the design docs. Covers are its first entry: the cover image is never altered (our art goes around it), every card works without a cover, every cover's source is recorded, a kill switch hides covers per book, per publisher or everywhere, there's a visible takedown contact, and sources get credit and a link back. A four-level risk ladder steps down from the full experience to no covers on specific triggers. An IP lawyer reviews it before public launch.
**Why:** Grim's direction (Nov 20): start with the most engaging cards possible inside the rules, with fallbacks prepared before they're needed; legal pressure most likely arrives with adoption, "a semi-good problem." Legal items will keep coming up, so they get their own home. ([progress log, Nov 20](./progress-log.md))

### 10.14 Input limits: the paragraph wrapper stays on; two limitations accepted
**Decision:** Three choices from the PR C review (#65). First, the wrapper that quotes the legacy paragraph as reader data is always on, with no setting to turn it off. This is a deliberate exception to "engine changes ship behind a setting". Legacy-v0 runs before Dec 5 sent the paragraph unwrapped, so they aren't directly comparable with later runs; PR D runs a smoke check to confirm nothing broke. Second, removing invisible characters also changes a few non-Latin scripts (Persian and Indic joiners, Arabic number signs, joined emoji). It's accepted for v0 and documented in `readerText.ts`; revisit when non-English readers are in scope (register S33). Third, the Hardcover tag step doesn't cut the AI's tags to its limit of 4. It's accepted until stage 12 removes that step with the old search path (register S31).
**Why:** The wrapper is a safety guard (10.5), and a switch could turn the protection off by mistake. A same-day wrapped-vs-unwrapped comparison isn't worth that risk on the frozen legacy set. The other two are low-risk limitations where a fix would cost more than it saves: v0's friend test is in English, and the tag step is retiring (principle 8). (Grim, Dec 5.) ([PR #65 review](https://github.com/grdengnome/book-recommender/pull/65#issuecomment-7441672393); [progress log, Dec 5](./progress-log.md))

---

## 11. How I work with AI tools

*I'm not a developer by training. These rules let me direct an AI-built codebase and still own every decision in it.*

### 11.1 Clear roles
**Decision:** I decide and review. A Claude chat diagnoses and writes instructions. Claude Code implements.
**Why:** Architecture decisions stay with me, not the coding agent.

### 11.2 One decision per instruction
**Decision:** Each instruction covers one decision, with stop-and-review checkpoints.
**Why:** Bundled changes hide which change caused which effect, and they're hard to undo.

### 11.3 Investigate, decide, then build
**Decision:** Raw output first, strategy second, code third.
**Why:** Several hypotheses I'd have built on were wrong (§6.1, §6.3, §8.3).

### 11.4 Written records at two levels
**Decision:** A concise progress entry per session, an eval log, and this file. Docs go straight to `main`; code goes through pull requests.
**Why:** Anyone, including future me, can see what happened and why. ([CLAUDE.md](../CLAUDE.md))

### 11.5 Pull requests can be made from a claude.ai session
**Decision:** Repo work can run from a claude.ai session with push access: Claude plans, branches and opens the pull request, explaining each step; the owner reviews and merges every PR. The Codespace and Claude Code workflow remains available, and either can be used on any day, as long as each starts from the latest `main`.
**Why:** It removes copying prompts and results between two windows while keeping the owner as the reviewer and keeping the learning in the review. ([progress log, Nov 1](./progress-log.md))

### 11.6 The top-professional check, shown in every plan and PR
**Decision:** Before a plan, feature, engine change or design decision, ask how a top professional would do it and go deeper, not bigger: what they'd do that wasn't asked for (ask before adding), what raw material they'd start from, which established methods and tools they'd use, and what outside check (eval, test, source, blind comparison, real reader) would show it's right. Every plan and PR description includes a short "Pro check" section. It pairs with the YAGNI guardrail and scales to the task.
**Why:** The question has improved almost every major decision so far, but a habit only lasts if it's written where every session reads it (CLAUDE.md) and visible enough to review. Without the YAGNI pairing it would drift into gold-plating. ([progress log, Nov 1](./progress-log.md))

### 11.7 Every change goes through a pull request, docs included
**Decision:** All changes, including doc-only ones, go on a branch and through a pull request that the owner reviews and merges. Replaces the earlier rule that doc-only changes could go straight to `main`.
**Why:** `main` is always something the owner approved, every change is a chance to learn from the review, and the cost is a few extra clicks on small fixes. ([progress log, Nov 1](./progress-log.md))

---

### 11.8 How PRs are reviewed, and main is protected
**Decision:** (Extended by 11.11: every code PR now gets an independent review.) Every PR description has a "Review focus" section naming the 1–3 files or sections worth Grim's eyes; Grim's review is: the description matches the agreed plan, checks are green, the flagged files read right, and anything surprising gets asked about. High-stakes PRs (the engine's prompt, hard-rule enforcement, the input guard, anything that reaches readers, safety or money) also get an independent cold review by a separate reviewer agent that didn't build the change, with its findings posted for Grim. `main` is protected by a GitHub ruleset: no deletion or force push, a PR is required (merge commits only), and the `checks` and `Vercel` status checks must pass before merging.
**Why:** Machines check mechanics; people check intent and risk. Grim isn't a developer, so his review focuses on what he can judge (does it match what we agreed, are decisions recorded in his words), and an independent reviewer covers the code where a mistake would reach readers. The ruleset turns "never merge on red" from memory into enforcement. ([progress log, Nov 5](./progress-log.md))

---

### 11.9 AI attribution stays on PRs and commits
**Decision:** PRs keep the "Generated with Claude Code" line and the session link; commits keep the Co-Authored-By line. Not added to CLAUDE.md, since it's the default.
**Why:** Provenance (which work was AI-assisted, useful in any future due diligence) and a "why" trail back to the conversation behind each change; it also fits building in public. Revisit if Squirmly gets collaborators and a contributing policy. ([progress log, Nov 5](./progress-log.md))


### 11.10 One-page plan in the repo
**Decision:** `docs/plan.md` is the single high-level view: the current target, Now / Next / Later (at most 3 items in Now), milestones with an appetite and a status, out of scope, budget and risks, shipped, and what comes after. It's updated only when something changes and reviewed in full at checkpoints; when a target ships, the page is archived and rewritten for the next one. It takes over from the Production Plan artifact, whose look-and-feel steps are folded into the plan and the roadmap. The other docs keep their jobs.
**Why:** The plan was spread across the progress log, the artifact, the v0 scope and the roadmap. Grim wanted one short, proven format he can read at a glance: Now / Next / Later (ProdPad), appetites and figuring-out vs executing (Shape Up), and a one-page brief. ([progress log, Nov 12](./progress-log.md))

### 11.11 Every code PR gets an independent review, against our own rules
**Decision:** Builds on 11.8. Review layers:
- **Automatic checks** (type check, linter, tests, golden test), as today.
- **Security and dependency scanning,** switched on.
- **An AI reviewer on every code PR:** a light pass for low-stakes changes, the full cold review for high-stakes ones. It works from a checklist of our own rules (the views and "never" list, contracts, no direct provider calls, YAGNI, the design doc and v0 scope).
- **A one-time baseline review** of the code we build on: the AI gateway, profile checks and input handling, the eval runner and judge, and the engine parts that survive the index.
- **A human expert review** at a major gate, such as before public launch.

**Triage, so suggestions don't create churn:** a finding blocks a merge only if it shows a concrete failure (a bug, a security risk, a broken rule of ours, or a measured cost or speed problem), stated as "given X, Y goes wrong." Style rewrites with no measurable benefit are declined. Out-of-scope ideas go to the backlog. Clean-ups wait until we're working on that code anyway.

**Proof of improvement:** every fix comes with a test that fails before and passes after. The golden test confirms nothing else changed. Anything that touches picks or speed is checked with the eval or timings.

**Measuring the reviewer:** an escaped-bug log records any bug found after merge that review missed. Claude remains the reviewer unless that log shows a need for a second model or a dedicated tool. AI code review tools go on the Tool Radar.

**The reviewer itself:** one versioned file in the repo (its instructions, our checklist, a fixed output format), used for every review so every part of the code gets the same lens; it can still flag anything else it spots. It is built on proven tools rather than from scratch:
- Anthropic's official code-review plugin: several specialist reviewers, with a confidence score per finding.
- Claude Code's built-in `/security-review` command for security, run inside working sessions.

The paid GitHub Action version (the same analysis, run automatically on every PR) stays off until Grim turns it on: when code changes happen outside our sessions, when others contribute, or before public launch, with its own spend-capped key. Until then, running `/security-review` is a required step (in claude.ai sessions, where that command isn't available, a separate reviewer agent applies the same method): every code PR's description includes a "Security review" line saying it was run and what it found, and a code PR without it isn't ready to merge. Community review plugins are skipped (unknown quality). CodeRabbit is the first trial if the escaped-bug log shows misses.

Set up as one small PR at the start of the index build.
**Why:** Grim isn't a developer and wants his blind spots covered without friction. A Claude reviewer checking Claude-written code can share blind spots, so the stack mixes deterministic tools, a cold reviewer, our own checklist and an occasional human. Strict triage and test-backed fixes keep changes to real, provable improvements that serve the app's direction. ([progress log, Nov 22](./progress-log.md))

### 11.12 An expert panel reviews against outside best practice, routed by what a PR touches
**Decision:** Seven specialist reviewers each live in one versioned file in `.claude/reviewers/`: reliability, supply chain, app security, AI safety, cost and performance, eval methods, and data and privacy. Each has a checklist tied to named primary sources (Anthropic's docs, OWASP, Google SRE, npm and OpenSSF). A routing table picks the experts from the files a PR touches, at most 3 per PR and none for docs-only PRs. Each expert gives a verdict, and findings use the same 80% confidence bar and an urgency level: P0 fixed at once in its own PR, P1 before the next milestone, P2 grouped into themed PRs, P3 to the backlog. A fix that would change what readers notice, or what the model sees or how it chooses, is a decision for the owner, never a plain fix. Sweeps run at each build gate (decision 9.14), as a full readiness review with a threat model before the friend test, and quarterly at the checkpoint as a drift check that also reviews the panel itself. A retroactive sweep of today's app runs first, before PR C. The panel improves through PRs, driven by the escaped-bug log, each expert's track record (`docs/quality/expert-panel-log.md`), changes in its sources, and the app growing into new areas (design and database experts arrive with those features). A package-audit job flags high or critical vulnerabilities on every PR without blocking merges.
**Why:** Our reviewer checks against our own rules, so it can't catch a gap in outside practice. On Nov 29, two ad hoc experts found what it couldn't: Anthropic's retry advice on PR #55, and a 4-day-old package release on PR #56. The owner isn't a developer and can't be the one who knows when to call an expert, so the routing makes it automatic. Running every expert on every PR was rejected, as slow, costly and mostly noise. The experts are still Claude agents, so tying each claim to an outside source and an automatic tool limits their shared blind spots; a paid human review stays the gold standard before public launch. The audit job doesn't block merges because a newly published advisory shouldn't block an unrelated urgent fix; it shows red, and the fix is scheduled by its level. (Grim, Nov 29.) ([progress log, Nov 29](./progress-log.md); [panel](../.claude/reviewers/README.md))

### 11.13 Status lives only in the plan; CLAUDE.md holds what changes slowly
**Decision:** `CLAUDE.md`'s "Current priority" section no longer lists what we're working on. It points to `docs/plan.md` (and the latest progress-log entry) and keeps only the goal and standing guardrails. Every PR that changes how the code works, a rule, or the plan updates `CLAUDE.md` and `docs/plan.md` in the same PR: the reviewer's checklist and the PR template's "Docs kept current" line check it. At each checkpoint, `CLAUDE.md` is read in full and pruned.
**Why:** The section copied fast-changing status that already lived in the plan, and the two drifted: on Nov 29 it still said the book index was being designed, six days after the design was finished. Every session reads `CLAUDE.md` first and trusts it, so stale lines quietly mislead, including the expert sweep about to run. One source of truth removes the drift instead of relying on memory; fully automatic rewriting was rejected as unnecessary. (Grim, Nov 29.) ([progress log, Nov 29](./progress-log.md))

### 11.14 A docs and knowledge expert joins the panel
**Decision:** An eighth expert, Docs and knowledge (`.claude/reviewers/docs-knowledge.md`), reviews every PR that touches a `CLAUDE.md`, a living doc, a README or a `.claude/` instruction file, and joins every sweep. It checks against docs-as-code practice (Write the Docs), the Diátaxis framework, Google's developer documentation style guide and Anthropic's guidance on `CLAUDE.md` files. Its checks: docs match the newest decision and the code; each fact has one owner doc that the others link to; status lives only in the plan; headers and links are honest. Accuracy and consistency only, never style rewrites. Like every expert, it finds and proposes; fixes go through triage and PRs. If its track record shows nothing useful across two sweeps, it folds back into a sweep step. Docs-only PRs, which had no review at all, now get this expert. It runs on top of the cap of 3 experts, so a code PR that updates its docs (as the rules require) never loses it to the cap; on those, it's a light check that the docs match the change.
**Why:** A Nov 30 review found docs drifting with nothing checking them: `v0-scope.md` still gives a median of about 30 seconds after 6.27 retired that goal, while the readiness bar says 20; `architecture.md` and `contracts-and-adapters.md` were last updated Nov 1 and give an old speed, cost and slot list; the "picks only from the pool" rule is written out in four places; and the reviewer's checklist keeps its own copy of `CLAUDE.md`'s rules. Every session trusts these docs, and the repo is the portfolio. A step inside the sweep was considered first, but it would have no owner, checklist or track record, and it would only run at gates. (Grim, Nov 30.) ([progress log, Nov 30](./progress-log.md))

### 11.15 `CLAUDE.md` holds what's durable, folder files hold the detail, and a test keeps them true
**Decision:** Builds on 11.13. The root `CLAUDE.md` holds only what stays true whatever we're working on: the north star, the principles behind the decisions, the rules the code enforces (each with its decision and the test that enforces it), temporary guardrails (each with an "Until" tied to a plan item) and pointers. How the code works today moves to folder files (`lib/engine/CLAUDE.md`, `lib/ai/CLAUDE.md`, `evals/CLAUDE.md`), which Claude Code loads when it works in that folder and which the PR that changes the folder updates. The root file imports `AGENTS.md`. An offline test (`tests/claude-md.test.mts`, part of `npm run check`, so it blocks merges) checks that every path, test file, setting and decision named in a `CLAUDE.md` exists and isn't superseded, that every temporary guardrail has an "Until", and that the root file stays within 150 lines; it also flags superseded decisions cited in living docs. New context arrives when Grim corrects the same thing twice (a line is proposed), at each build gate (the changed area's folder file is read), and at each checkpoint (every file is read in full and pruned). The progress-log and decision-log formats move to `docs/engineering/repo-guide.md`.
**Why:** On Nov 30 the old file was 167 lines and wrong in ways nothing caught: "five engine jobs" (there are six), "run all 11 cases" (the current set has 21 readers and the plan calls for about 50), a bake-off guardrail with no end, a cover fallback chain that isn't in the code, and the Next.js warning in `AGENTS.md` never loaded. Rules without an end date and prose copies of the code go stale; files next to the code and a test that fails on drift don't rely on memory. The review also found that the rule that length overflow never fails a request (8.8) had no test. (Grim, Nov 30: folder files yes, the test blocks merges.) ([progress log, Nov 30](./progress-log.md))

---

## 12. Open questions I'm carrying

- **Does tag relevance still favor popular books?** Needs logging first.
- **Cross-case repeats** within a run. Pool size alone doesn't create variety.
- **Thin or empty pools** error cleanly by design; no recovery path yet.
- **One eval case never gets Hardcover candidates**: its input names no genre or mood to map.
- **Replace or re-describe** a pick whose corrected description no longer fits.
- **The question-flow stopping threshold** needs real usage data.
- **Raw catalog data leaks into display text** (non-Latin author names, missing co-authors). Scheduled: card-ready output in [spec §4b](./product/spec.md).
- **Does Café Bookshop stay in the random theme rotation** now that it's also the home theme? ([design §5](./design/design-system.md))
- **Reveal-prompt wording for Fantasy, Superhero, Mystery and Sci-fi.** Every theme's wrapping is decided; only the café's "Tap to unwrap" wording is settled, and the other four are placeholders. ([design §9](./design/design-system.md))
- **How to keep the question flow fresh:** wording variety (answer formats settled in 13.35, scenes in 13.45; longer-term ideas in [spec §6](./product/spec.md)). The existing first-question template stays. ([design §7](./design/design-system.md))
- **How rarity tiers are assigned** (Staff pick, First edition, Holy grail). ([design §10](./design/design-system.md))
- **The final app name.** "The book recommender" is the generic name until branding is final (1.13; "Squirmly", 13.77, is paused). Grim currently favours **Jonra** (Dec 13), not yet adopted; the final name still needs a trademark search, a domain, and the Instagram and TikTok handles.

---

## 13. Visual design

### 13.1 Design before data store
**Decision:** Start the visual design pass now; move the data store and rate limit to just before the site goes public.
**Why:** Nothing uses the data store while the site is private and has no screens. Deploying already surfaced the hosting constraints the foundation phase was meant to find. ([progress log, Oct 3](./progress-log.md))

### 13.2 Readers first, not recruiters
**Decision:** Design for the book nerd who cares about a book's whole presentation; aim for a cult following.
**Why:** A product built for its real audience makes a better portfolio piece than a demo built for reviewers. ([design §1](./design/design-system.md))

### 13.3 Clean, never quiet
**Decision:** Few words and one idea per screen, at 7–8 out of 10 energy; the reveal is the 10.
**Why:** My first framing ("calm canvas, big moments") read as stock. Every screen needs personality; restraint comes from word count and focus, not muted color. ([design §2](./design/design-system.md))

### 13.4 Rotating themes on one shared structure
**Decision:** The app opens in a different genre theme each visit. Every theme uses the same layout; only the skin changes (fonts, colors, shapes, art, wording).
**Why:** Rotation keeps the app fresh. A shared structure means each screen is built once, and it still feels like one product. ([design §3](./design/design-system.md))

### 13.5 Five themes at launch
**Decision:** Bookshop (replaced by Café Bookshop, 13.11), Fantasy, Superhero, Mystery, Sci-fi. Horror, historical, and romance come later.
**Why:** Five is enough for variety while each gets real care; a weak theme hurts more than a missing one. Horror was held back as the most likely to feel wrong on the wrong request. ([design §4](./design/design-system.md))

### 13.6 A theme changes everything, not just color
**Decision:** Fonts, button shapes, input fields, cards, and wording all follow the theme.
**Why:** Early versions felt like one template recolored. Distinct shapes and voice are what make each theme feel like its genre. ([design §4](./design/design-system.md))

### 13.7 Themes are decoration, picked at random
**Decision:** A theme doesn't signal the genre of the picks. Skinning each reveal to its book's genre is a later step.
**Why:** Random rotation is simple and needs no engine change. Matched reveals need a genre label per pick. ([design §5](./design/design-system.md))

### 13.8 One book per reveal screen
**Decision:** Reveal each pick on its own screen with the cover dominant, then show all three together, with a detail page per book.
**Why:** A single cover gets full attention, which makes each pick an event; comparison comes after. ([design §3](./design/design-system.md))

### 13.9 Light or dark by theme; the toggle waits
**Decision:** Each theme is whichever mode suits it. No user light/dark toggle in v0.
**Why:** A toggle would double five themes into ten skins. ([design §4](./design/design-system.md))

### 13.10 The worm as a recurring brand detail
**Decision:** One small worm on key screens in every theme, costumed for the theme.
**Why:** It ties the themes together as one brand without a heavy logo. ([design §6](./design/design-system.md))

### 13.11 Café Bookshop replaces Bookshop
**Decision:** The Café Bookshop theme replaces the Bookshop theme.
**Why:** A real bookstore-café photo gave a warmer, more specific look (low light, vintage browns, brick, rain) that fits the cozy feel readers love. ([design §4](./design/design-system.md))

### 13.12 Café Bookshop is the home theme
**Decision:** Screens outside a themed session (settings, profile, How it works, and errors that happen outside a session) use Café Bookshop. Errors inside a themed session use that session's theme (13.17).
**Why:** It gives the app one consistent backbone without overshadowing the rotating themes. ([design §5](./design/design-system.md))

### 13.13 No question counter
**Decision:** Question screens show no question counter or total.
**Why:** The flow asks a varying number of questions, so a total would be a promise it can't keep. ([design §3](./design/design-system.md))

### 13.14 The question is the visual focus
**Decision:** The question is the largest text on the screen, with one highlighted phrase and a quieter lead-in line above.
**Why:** The user should read the question first. ([design §3](./design/design-system.md))

### 13.15 An honest, uncrowded loading screen
**Decision:** The loading screen states an honest wait estimate and gives each section clear space. The estimate should shrink once the engine is faster.
**Why:** A stated wait feels shorter, and crowded text overwhelms. ([design §3](./design/design-system.md))

### 13.16 An attention signal for rejection and error screens
**Decision:** Rejection and error screens use one dedicated attention colour per theme, a header chip, and changed scene lighting. Fonts stay the same.
**Why:** It signals "something needs you" while staying on brand; a font change reads as a bug. ([design §3](./design/design-system.md))

### 13.17 Every screen in every theme
**Decision:** Each theme gets its own version of every screen, and a session stays in one theme throughout.
**Why:** Themes should feel seamless, not fall back to the café mid-session. ([design §5](./design/design-system.md))

### 13.18 A different setting on every screen
**Decision:** Within a theme, each screen shows a different setting from that theme's world (Mystery: street, desk, office window, dead-end alley).
**Why:** Repeating one scene across a session gets boring; varied settings keep it interesting while the shared palette, fonts, and worm keep it cohesive. ([progress log, Oct 5](./progress-log.md#october-5-2026--static-design-complete-all-40-screens-mocked))

### 13.19 A living design system
**Decision:** The visual design is a living system, not a locked spec. Mockup source files are kept in `docs/mockups/` as a snapshot.
**Why:** The owner expects to keep improving screens and adding themes, and the artwork is worth protecting and reusing. ([progress log, Oct 5](./progress-log.md#october-5-2026--static-design-complete-all-40-screens-mocked))

### 13.20 The primary button appears only when there is something to submit
**Decision:** The primary button is hidden until an answer is chosen or text is typed, and hides again if that is undone. Its space is reserved so nothing shifts.
**Why:** One action at a time. A greyed-out button makes people wonder why it won't work, and its arrival is direct feedback. ([design §7](./design/design-system.md))

### 13.21 The first question enters at full pace, later ones faster
**Decision:** The first question's entrance takes about 2s; later questions run the same sequence about 40% faster.
**Why:** The pause helps focus on the first question but would get tiresome across several. ([design §7](./design/design-system.md))

### 13.22 A big, theatrical reveal
**Decision:** The reveal is big and theatrical, modelled on a trading-card pack opening.
**Why:** It is the moment the whole flow builds to, and should feel like an event. ([design §9](./design/design-system.md))

### 13.23 Several reveal styles
**Decision:** Multiple reveal styles: three for v0, more over time. The same style never plays twice in a row.
**Why:** A single animation gets old across three picks and repeat visits. ([design §9](./design/design-system.md))

### 13.24 One wrapping per theme
**Decision:** Each theme has one wrapping, removed the same way in every reveal style.
**Why:** It keeps the work to five wrappings instead of fifteen combinations. ([design §9](./design/design-system.md))

### 13.25 Tap the wrapped book to reveal it
**Decision:** The user taps the wrapped book to reveal it; there is no button.
**Why:** Fewer words on screen, and it feels like uncovering the book yourself. ([design §9](./design/design-system.md))

### 13.26 The cover dominates the reveal
**Decision:** The cover is the largest thing on screen; the details are small and fade in after it lands.
**Why:** Nothing should distract from the cover. ([design §9](./design/design-system.md))

### 13.27 The cover can be tilted and looked at closely
**Decision:** After the reveal, the cover can be tilted by dragging and brought forward for a closer look by tapping.
**Why:** Covers are the art, and readers will want to study them. ([design §9](./design/design-system.md))

### 13.28 Loading progress shows real engine stages, without wording
**Decision:** The loading screen shows three progress bars tied to real engine stages, with no stage wording.
**Why:** Visible progress is reassuring, naming the steps adds words nobody needs, and progress must never be faked. ([design §11](./design/design-system.md))

### 13.29 On the loading screen, the scene leads
**Decision:** The scene leads the loading screen; the order ticket and headline are small.
**Why:** The wait is the longest moment in the app, and a living scene is better company than large text. ([design §11](./design/design-system.md))

### 13.30 Scene props fade once the cover is revealed
**Decision:** The worm and small scene objects fade out once the cover lands.
**Why:** They distract from the cover and look stranded behind it. ([progress log, Oct 7](./progress-log.md))

### 13.31 The author fact arrives last on the loading screen
**Decision:** The author fact appears later than the rest of the loading screen, about 8 to 10 seconds in, with a slow fade.
**Why:** Arriving after the reader has settled makes it a pleasant surprise instead of more text to read at once. ([progress log, Oct 7](./progress-log.md))

### 13.32 The worm keeps its mascot form in every theme
**Decision:** The worm stays one wavy line, one eye and one prop in every theme; it is never redrawn as a different character.
**Why:** A consistent mascot builds the brand; a redrawn face reads as a different character. ([progress log, Oct 7](./progress-log.md))

### 13.33 Fantasy's wrapping uses only the theme's own colours
**Decision:** The Fantasy wrapping uses only violet, ivory, crimson and gold.
**Why:** Unrelated colours made the book look like it came from another theme. ([progress log, Oct 7](./progress-log.md))

### 13.34 Question-screen motion for three themes waits for a question-flow pass
**Decision:** Question-screen motion for Fantasy, Superhero and Sci-fi is deferred until a question-flow pass.
**Why:** New answer formats would mean redoing it. ([progress log, Oct 7](./progress-log.md))

### 13.35 Five answer formats for v0
**Decision:** Questions use five answer formats: pick one, open text, this or that, pick a few, and scale.
**Why:** Variety keeps the flow fresh, and the scale is one value, so it's cheap for the engine. ([progress log, Oct 8](./progress-log.md))

### 13.36 Choose by cover is deferred
**Decision:** An answer format where the reader picks between book covers is deferred.
**Why:** It needs real covers and is a bigger lift. ([progress log, Oct 8](./progress-log.md))

### 13.37 Book length is asked as a hold-to-pour with four bands
**Decision:** Length is asked by pressing and holding to pour a cup, across four bands.
**Why:** A tester said length is a real factor in choosing a book; a different gesture from the slider avoids repetition; four bands are enough. ([progress log, Oct 8](./progress-log.md))

### 13.38 This-or-that card art moves gently
**Decision:** The illustrations on this-or-that cards move gently on a loop.
**Why:** Still pictures felt flat; subtle motion makes the choice feel alive without distracting. ([progress log, Oct 8](./progress-log.md))

### 13.39 More moods via swap, not a longer list
**Decision:** "More moods" swaps the unpicked mood tags for a fresh batch instead of lengthening the list.
**Why:** Choices felt limited, but the screen fits about 11 tags. ([progress log, Oct 8](./progress-log.md))

### 13.40 A rule-out question joins the pool
**Decision:** A pick-any question for turn-offs joins the follow-up pool; its picks act as hard filters.
**Why:** Turn-offs are one of the strongest signals for avoiding a bad pick, and it reuses pick a few, so there's nothing new to build. ([progress log, Oct 12](./progress-log.md))

### 13.41 Formats stop at five for v0
**Decision:** v0 keeps the five answer formats from 13.35 and adds no more.
**Why:** Every format is built five times, once per theme. ([progress log, Oct 12](./progress-log.md))

### 13.42 Length is one hold-to-fill gesture with a themed object per theme
**Decision:** Length is asked with the same press-and-hold gesture in every theme, filling a themed object (coffee, typewriter page, cauldron, skyscraper, warp core).
**Why:** Coffee didn't fit the other themes; the same gesture keeps it learnable. ([progress log, Oct 12](./progress-log.md))

### 13.43 Non-answer buttons get their own shape
**Decision:** Buttons that aren't answers ("More moods", opt-outs) are rounded, softly tinted pills.
**Why:** Users need to tell an action or opt-out from an answer before tapping. ([progress log, Oct 12](./progress-log.md))

### 13.44 Wording: themed name, plain meaning first
**Decision:** Each option shows its themed name, then a short line that starts with the plain meaning. Opt-outs say plainly that there's nothing to rule out.
**Why:** "Event horizon", "Grey zone" and an unclear opt-out confused a reviewer; flavour stays, clarity leads. ([progress log, Oct 12](./progress-log.md))

### 13.45 Every question gets its own scene in every theme
**Decision:** Each question has a different scene behind it, in every theme.
**Why:** It keeps the flow fresh and shows more of each theme's world. ([progress log, Oct 12](./progress-log.md))

### 13.46 The this-or-that pool grows to about 12 pairs
**Decision:** Eight more this-or-that pairs are written, for about 12 at launch, with one art set shared across themes.
**Why:** Four pairs repeat quickly; wording is cheap and one art set serves all themes. ([progress log, Oct 12](./progress-log.md))

### 13.47 Superhero's length question is accepted for now
**Decision:** Superhero's length question (flying the worm up a skyscraper) stays as is for v0.
**Why:** It works well enough to move on; it's flagged for a later pass. ([progress log, Oct 12](./progress-log.md))

### 13.48 Covers are their own gated workstream
**Decision:** Covers are a separate workstream with a gate: nothing moves toward launch until real covers pass a reveal check.
**Why:** The cover is the app's aha moment. ([progress log, Oct 13](./progress-log.md))

### 13.49 Coverage is fine; sharpness is the gap
**Decision:** Cover work focuses on sharpness, not coverage.
**Why:** 55 of 57 real picks had a real cover, but the typical one is about 326×500, against about 570px wide for a crisp phone reveal. Judged usable by eye on a phone. ([cover research summary](../experiments/cover-research/summary.md); [progress log, Oct 13](./progress-log.md))

### 13.50 Hardcover covers only with a strict title and author match
**Decision:** A Hardcover cover is used only when its title and author strictly match the pick.
**Why:** Its loose search returned a likely wrong book's cover 37 times in 207. ([progress log, Oct 13](./progress-log.md))

### 13.51 Faithful 2× enhancement is the base for the card
**Decision:** Every card starts from a faithful 2× upscale (EDSR-style) of the real cover. GPU timing is to be measured during the build.
**Why:** In a blind test on a phone, the 2× version was picked as sharper 8 times out of 10, and it never alters the cover. ([progress log, Oct 13](./progress-log.md))

### 13.52 The card treatment never edits the cover
**Decision:** The card adds a frame, a holographic sheen on tilt, a glow drawn from the cover's own colours, and a rarity feel. The cover itself is never edited.
**Why:** It keeps the publisher's art intact, and readers trust real covers. ([progress log, Oct 13](./progress-log.md))

### 13.53 A card bank, pre-filled before launch
**Decision:** A card bank stores each book's best cover, enhanced version, colours and fake-cover flag, so each book is processed once. Commonly picked books are pre-filled before launch.
**Why:** Enhancement is too slow to repeat per request, and a pre-filled bank means most reveals start sharp. ([progress log, Oct 13](./progress-log.md))

### 13.54 Google Images is not a cover source
**Decision:** Google Images is not used for covers.
**Why:** There's no supported access (Google's search API is closed to new users and shuts down January 1, 2027), and no way to verify it's the right book. ([progress log, Oct 13](./progress-log.md))

### 13.55 The reveal is a 3D book, not a card
**Decision:** The revealed pick is a 3D book. This replaces the card frame from 13.52; the cover is still never edited.
**Why:** On a phone the book reads as a book and makes rarity physical. The card only looked better on desktop. ([progress log, Oct 14](./progress-log.md))

### 13.56 Paperback by default, format from edition data
**Decision:** The book is a paperback unless the edition's data says hardcover. Thickness comes from the page count.
**Why:** Most books today are paperbacks, and realism builds trust. ([progress log, Oct 14](./progress-log.md))

### 13.57 The spine is designed, with a worm publisher mark
**Decision:** The spine takes its colour from the cover's left edge, carries the title and author's surname, and has a small worm "publisher mark" at the foot.
**Why:** Users will see spines often (exits, later a collection shelf), so it's a brand moment. ([progress log, Oct 14](./progress-log.md))

### 13.58 Rarity tiers: Staff pick, First edition, Holy grail
**Decision:** The tiers are Staff pick, First edition and Holy grail. Holographic is the top tier, above gold.
**Why:** Bookshop and collector language; holographic reads as rarer than gold. ([progress log, Oct 14](./progress-log.md))

### 13.59 Rarity shows on page edges and a cover foil sheen
**Decision:** Rarity shows on the page edges and as a foil sheen over the cover that never alters the art.
**Why:** It makes rarity visible on the book itself while keeping the publisher's art intact (13.52). ([progress log, Oct 14](./progress-log.md))

### 13.60 The reveal book in all five themes
**Decision:** The book itself is identical in every theme; the room, rarity badge, type, buttons, details panel and spine worm change per theme.
**Why:** It follows the shared-structure rule (13.4): one layout, and only the skin changes per theme. ([progress log, Oct 15](./progress-log.md))

### 13.61 Wrapping and book share one slot
**Decision:** The wrapping and the book share one 284 × 426 slot, centred 275px down the screen; the wrapping is sized to the cover.
**Why:** No jump at the reveal: the handoff from wrapping to book lands within 0.1px. ([progress log, Oct 15](./progress-log.md))

### 13.62 Details arrive in stages
**Decision:** After the book lands: title and author at about 1s, stats at about 2s, "why it's for you" at about 3.5s, buttons at about 4.5s.
**Why:** The reveal gets the user's full attention first. ([progress log, Oct 15](./progress-log.md))

### 13.63 Every theme has its own details panel
**Decision:** The details sit on a panel in each theme's style: Café jar-label card, Mystery noir title card, Fantasy manuscript panel with the title ribbon across it, Superhero comic panel, Sci-fi cut-corner readout.
**Why:** It cleanly separates the cover from the words. ([progress log, Oct 15](./progress-log.md))

### 13.64 Dark covers get light inside the book, never a shape behind it
**Decision:** When a cover's edge matches the room, the book gets a soft light inside it in the theme's light source; Mystery adds a wet-street glint, and Superhero uses an ink line on the book's edges. Never a flat shape behind the 3D book.
**Why:** Flat shapes looked boxy and lagged when the book turned. Measured separation went from 17 of 90 flagged to 0. ([progress log, Oct 15](./progress-log.md))

### 13.65 Missing cover uses each theme's light material
**Decision:** A missing cover shows a themed placeholder made in each theme's light material.
**Why:** A dark placeholder vanished into the dark rooms. ([progress log, Oct 15](./progress-log.md))

### 13.66 Spine worm costume only on spines 16px and up
**Decision:** The spine worm wears its theme costume on spines 16px wide and up, and is a plain worm below that. Fantasy: wizard's hat; Superhero: cape at mid-body (design §6).
**Why:** Props don't read on thin spines. ([progress log, Oct 15](./progress-log.md))

### 13.67 Fantasy titles stay in Uncial Antiqua
**Decision:** Fantasy book titles stay in Uncial Antiqua; stats use Alegreya.
**Why:** Grim prefers Uncial for titles; its legibility is still to be checked with the glance test. ([progress log, Oct 15](./progress-log.md))

### 13.68 Shorter suspense for picks 2 and 3, tap to skip
**Decision:** Pick 1 builds suspense for 3s, picks 2 and 3 for 1.8s. Tapping during any build tears the wrapping off.
**Why:** It stops the third unwrap feeling like waiting. ([progress log, Oct 15](./progress-log.md))

### 13.69 Design passes are checked against a stress set
**Decision:** Design passes are checked against a stress set of test covers, measured cover-to-room separation and text contrast, and the phone's real width (358px), not just the best-case samples.
**Why:** It catches problems the best-case samples hide. ([progress log, Oct 15](./progress-log.md))

### 13.70 Working app name "The Worm" (superseded)
**Decision:** The working app name is "The Worm". The final name is decided before public launch, after a clearance search.
**Why:** Two book apps already use "Worm", and "The" doesn't distinguish a trademark; the worm mascot survives any rename. ([progress log, Oct 17](./progress-log.md))
**Superseded** on October 18 by 13.77.

### 13.71 The book opens into the detail screen
**Decision:** "Open the book", or tapping the landed book, opens the detail screen: the cover swings open over 1.5s and the detail sheet grows partway through.
**Why:** "Tell me more" was unclear, and opening the book makes the detail feel like part of the reveal. ([progress log, Oct 17](./progress-log.md))

### 13.72 Detail screen layout
**Decision:** Cover; English title, with the original-language title below; subtitle separate; author; year, pages and format; rarity. Then "Why it's for you", "The story", and a third section, with the actions pinned at the bottom.
**Why:** Taken from the mockups and checked with real engine text lengths. Resolves the open question of how much detail goes on the reveal screen versus the detail screen. ([design §10a](./design/design-system.md); [progress log, Oct 17](./progress-log.md))

### 13.73 "The story" is an engine-written summary
**Decision:** "The story" is a 2–3 sentence summary the engine writes from the catalog description, verified by the description check. It is left out when the catalog has nothing usable.
**Why:** Raw catalog text ranges from empty to 1,700 characters of junk. ([spec §4b](./product/spec.md); [progress log, Oct 17](./progress-log.md))

### 13.74 The third section's heading follows the pick
**Decision:** The engine writes the third section's heading for each pick, about 5 words at most.
**Why:** Many users will know these books, so the angle isn't always obscurity. ([progress log, Oct 17](./progress-log.md))

### 13.75 Detail actions: Love it, Not for me, Read it
**Decision:** Love it is recorded; Not for me is recorded and reveals "Show me another"; Read it swaps in a reserve immediately.
**Why:** They carry the 👍 / 👎 / "Already read it" actions from spec §4c. ([progress log, Oct 17](./progress-log.md))

### 13.76 Commission disclosure sits directly under "Find this book"
**Decision:** The commission disclosure sits directly under "Find this book", and is hidden when the link falls back to Open Library.
**Why:** The FTC wants disclosure close to the link, and Bookshop.org requires it. ([progress log, Oct 17](./progress-log.md))

### 13.77 Working app name changes to "Squirmly"
**Decision:** The working app name changes from "The Worm" to "Squirmly". Backups: Squirmi, Luciole, Matita, Aldus, Smudge. Still open before launch: a proper trademark search, buying a domain, and claiming the handles (§12).
**Why:** An existing iPhone app called "Worm" (Books category, a social reading app) is a direct conflict. Squirmly is distinctive, spelled the way it sounds, two syllables, and easy to pass on by word of mouth (Beli-style), and it keeps the worm mascot and spine marks. Quick checks on Oct 18: no app named Squirmly on the App Store or Google Play; no trademark filed for SQUIRMLY; live SQUIRMY marks cover audio recordings, toys and infant products, not book apps; squirmly.com is for sale ($2,299) and getsquirmly.com looks available. Instagram and TikTok handles not yet checked. ([progress log, Oct 18](./progress-log.md))

### 13.78 Art direction v1 from a full image review
**Decision:** After reviewing all 67 question-flow drawings (keep 12, fix 23, cut 31) and eight fix batches (37 approved), the shared traits of the keepers became the [art direction](./design/art-direction.md): one clear subject, a real ground, layered depth, physically correct scenes, one quiet motion, subtle accents.
**Why:** Inconsistent art was the weakest part of the prototype; written rules let every drawing, whoever or whatever makes it, be checked the same way. ([progress log, Nov 1](./progress-log.md))

### 13.79 Test AI image generators before drawing more by hand
**Decision:** Before more code-drawn SVG art, a small, low-cost bake-off tests image generators art-directed by Claude: first a style exploration on an open brief, then a consistency test on a set of scenes, plus an owned style model trained on approved images. Soft whole-scene motion is enough, so raster images are acceptable. Judged blind on a phone against today's drawings.
**Why:** Three intensity scenes failed 3–4 times each, and the cuts were mostly the limits of hand-coded SVG; the rendering style itself may have been shaped by those limits. Concepts, themes and principles stay; only the drawing tool and style are in question. ([progress log, Nov 1](./progress-log.md))

---

## 14. Architecture and repo structure

### 14.1 Everything swappable: contracts and adapters
**Decision:** Every part likely to change (AI models, book sources, covers, image generation, storage, question flow, themes, the reveal renderer, security) talks to the rest of the app through a contract, with adapters that plug in and settings that choose them. Content lives as data; each contract has a test; feature flags let new parts run beside old ones. Guardrail (YAGNI): add a contract only when two options already exist, a swap is planned, an outside service is involved, or change would be expensive later. Details: [contracts and adapters](./engineering/contracts-and-adapters.md).
**Why:** New models and tools appear constantly; swapping one must not break the app. The guardrail stops the opposite failure: layers built for a future that never comes. ([progress log, Nov 1](./progress-log.md))

### 14.2 Feature folders for the app, shared folders for the infrastructure
**Decision:** The repo is organized by feature (`features/discover`, `feedback`, `collection`, `you`, `privacy`) on shared infrastructure (`ui/`, `themes/`, `lib/`). A piece moves to shared only when a second feature needs it, and features never import from each other. Also decided: keep the repo name until Squirmly is claimed, no licence for now (all rights reserved), keep design prototypes in the repo. Details: [repo guide](./engineering/repo-guide.md).
**Why:** The roadmap is a list of features, so feature folders mirror the product and keep changes contained, while shared infrastructure keeps the swappable parts in one place. A layer-based layout was considered first and rejected: it suits small apps but spreads one feature across many folders. ([progress log, Nov 1](./progress-log.md))

### 14.3 No permanent model choices; the best speed–quality balance per job
**Decision:** Every AI job can use any model or provider, chosen for the best balance of speed and quality for that job and re-evaluated as better options appear. Today's Sonnet 5 and Haiku 4.5 choices are current, not fixed. A change ships only when the job's eval and timing hold or improve. How models run (in parallel, streamed, cached, routed by job size, started early) is part of the choice and an ongoing research track.
**Why:** Models improve monthly, and speed matters as much as quality to a reader waiting for a reveal. The swappable AI gateway (14.1) makes changing a model one setting; this decision makes reviewing it a habit. ([progress log, Nov 1](./progress-log.md))

### 14.4 One AI gateway for every model call; proven by a golden-request test
**Decision:** Every model call goes through `lib/ai/gateway.ts`. Engine code asks for its job's model (`modelFor`) and sends through the gateway; `lib/ai/slots.ts` assigns a model to each of the five jobs; `lib/ai/models.ts` lists each model's provider and price; `lib/ai/anthropic.ts` is the only code that talks to Anthropic. An `AI_SLOT_<JOB>` setting overrides one job's model for an experiment; an unknown model falls back to the default with a warning. A test fails if any file outside `lib/ai/` talks to a provider or names a model. Requests keep Anthropic's message format for now; a provider-neutral format is added with the first non-Anthropic adapter (YAGNI). Proof the refactor changed nothing: a golden copy of every request the engine sends (headers, timeouts, bodies) and its response, saved before the change and compared on every PR. The restructure's PR 4 was split into 4a (gateway) and 4b (engine move) to keep each reviewable.
**Why:** Five files each built their own Anthropic request with a hard-coded model, so a model change touched code across the engine. Now it's one setting plus that job's eval (14.3). An exact offline comparison is a stronger and free proof than comparing two paid eval runs, whose picks vary even when nothing changes; one paid run afterwards confirms the live connection. Rejected for now: a provider-neutral request format and per-job evals, until a second provider or a model swap is actually tested. ([progress log, Nov 1](./progress-log.md))

### 14.5 The engine lives in lib/engine/, by pipeline stage; the route is only a front door
**Decision:** The engine moved into `lib/engine/`, one folder per stage: `sources/` (Open Library, Hardcover), `pool/` (merge and grounding), `picks/` (selection shape, streaming, validation), `cards/` (writing, shortening), `verify/` (lookup, description check). The pipeline's recipe moved out of `app/api/recommend/route.ts` into `lib/engine/recommend.ts` as `recommend({ tasteDescription, evalTag })`, which can be called without a web request; the route (26 lines) checks the request and the AI configuration and calls it. Eval cases became data: `evals/cases/<set>.json`, run by one runner (`evals/run.mjs`, `SET=`); the original 11 are frozen as `legacy-v0` and never edited, so results stay comparable, and new sets are new files. Deferred: a shared `BookSource` contract, because Open Library (searched by the model, round by round) and Hardcover (fetched once, up front) work differently enough that a common shape now would be a guess; revisit when a third source is tried.
**Why:** Stage folders mirror the architecture diagram, and the move was the one time renaming was free. A callable engine lets tests, scripts and future routes (for example "Not quite? Try again") reuse the pipeline without copying it. Freezing the old cases and adding new sets keeps every past result comparable while the eval set catches up with the app. Proved unchanged by the golden-request test; a new test shows `recommend()` called directly returns the route's exact answer. ([progress log, Nov 2](./progress-log.md))

### 14.6 Every AI job has its own model slot; a model pass follows each finished design
**Decision:** Every AI job, including new ones (like version C's final choice), gets its own slot in `lib/ai/slots.ts`. Once each piece's design is settled, a model pass tries faster, cheaper models slot by slot and keeps one only where that job's eval shows quality holds. First candidates: C's first cut, tag mapping, card writing.
**Why:** Grim's direction (Nov 9): faster models are a major speed and cost lever, but changing design and model at once hides which one helped. Builds on decision 14.3. ([progress log, Nov 9](./progress-log.md))

### 14.7 Four storage-side contracts for the book index
**Decision:** The index work adds contracts for books (only the build pipeline writes; the app reads), reader data (the app adds and reads; only the owner's delete script removes), card files (original and enhanced covers, later rarity variants; v0 provider from a small storage bake-off, Cloudflare R2 the likely default) and the image engine (the cover enhancer now, rarity design later, recording each recipe). Each gets a fake stand-in so tests stay offline. A Neon branch is used for development and evals; Neon, file storage and Vercel share a region; the app connects through Neon's connection pooler.
**Why:** Each part changes for different reasons, so each provider must be swappable alone (14.1). Grim wants the design engine swappable in particular. Separate test data keeps experiments away from friends' data. ([book index design](./engineering/book-index-design.md); [progress log, Nov 20](./progress-log.md))
