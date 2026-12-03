# Book Recommender — Spec

> **Status:** Reference · Partly superseded. The question flow in §4a is replaced by [question flow v2](./question-flow/v2-design.md), and the v0 scope by [v0 scope](./v0-scope.md). The engine sections (§4b, §5) are current. Full rewrite pending. Last reviewed Nov 1, 2026.

*Current state of the product and its design. Decisions, reversals, and rejected paths are in [`decisions.md`](../decisions.md); this file says what the product is and how it works. Last updated October 17, 2026.*

---

## 1. Product summary

An AI book recommender whose wedge is *taste articulation*: turning a user's mood, preferences, and feedback into **non-obvious, high-quality recommendations** drawn from real catalogs, delivered as cards. The differentiator isn't "recommends books"; it's "recommends the books a thoughtful friend with eclectic taste would, not the bestseller list everyone already knows." This fights how LLMs behave by default (Flag A), and solving that visibly is the portfolio-worthy part.

---

## 2. Core scope decision

The original idea was three products in one: a recommender, a Beli-style ranking system, and a reading tracker, plus Goodreads import, profiles, and gamified prompts. Only the recommender is an AI problem.

| Tier | Scope | Why |
|---|---|---|
| **v0 (build this)** | The recommender as a complete, deployed product: question flow → 3 cards → feedback and rejection path, plus the eval system behind it (full list in §4) | This is the AI, and the portfolio piece. A live link beats a repo |
| **v1 (next)** | Shelves, profiles, returning-user persistence | Conventional features that make it a real product |
| **Later** | Beli-style ranking, Goodreads import, gamified visual prompts | High effort, none of it AI; import has a hard external dependency (Flag C) |

**v0 status (Sept 29):** the engine is complete (§5). The product around it is designed (§4) and next to build (§8).

---

## 3. Where AI earns its keep (and where it doesn't)

| Genuinely AI (LLM-shaped) | NOT AI (conventional code) |
|---|---|
| Picking recommendations from the candidate pool | Ranking (a pairwise sort, Elo-style) |
| Mapping a taste description to Hardcover tags | Shelves and organization (basic data storage) |
| Writing the taste summary from question answers | Goodreads import (data plumbing) |
| Deciding whether to ask another question | Card UI, navigation, animation |
| Writing card hooks; checking flagged descriptions | Cover lookup, links, logging |

---

## 4. v0 specification

### 4a. Core flow

> **Superseded by decision 2.20** ([decisions](../decisions.md)); rewrite pending question flow v2 design. Principles for the rewrite: [question-flow-principles.md](./question-flow/principles.md).

The opening page *is* the recommender (no landing or login wall). The flow:

**Questions (3 backbone + 0–2 follow-ups) → loading → 3 cards → feedback / rejection path.**

- **Input mode:** every question is tap-to-answer with a "write your own" fallback. Nothing requires typing.
- **Backbone (always asked):** anchor ("a book you loved") → why ("what stuck with you?": the writing / the world / the characters / the ideas / the feeling) → appetite (comfort ↔ strange). Fixed structure, rotating wording: 2–3 phrasings per question at launch, growing toward 4–5.
- **Anchor entry:** autocomplete against a catalog as the user types, with a "use what I typed" escape. Suggestions appear after 3+ characters and a short typing pause, target under ~1 second, and never block progress. Source (Open Library or Hardcover search) is chosen by measured speed.
- **Adaptive follow-ups:** after the backbone, one small model call judges whether the signal is enough. If not, it asks 1–2 targeted follow-ups (mood, length, turn-off) aimed at the thin category. No fixed question count; a guardrail stops the loop if confidence isn't improving (threshold TBD from usage data).
- **Answer formats:** pick one, open text, this or that, pick a few, and scale. Each question uses one; a run mixes them ([`design.md`](../design/design-system.md) §8).
- **Length:** four bands: One sitting (under 120 pages), A weekend (120–300), A few weeks (300–500), The long haul (500+). Length acts as a direct filter on page count, which is already fetched for the reveal clues. "One sitting" stops at 120, not 100, so the pool isn't too thin. Labels vary by theme (for example Sci-fi: A quick hop / Across the system / Interstellar / Another galaxy); the bands stay fixed.
- **Rule out:** a pick-any follow-up in the pool for turn-offs (gore, sad endings, long series and so on; full list in [`question-bank.md`](./question-flow/question-bank.md)). Its picks act as hard filters.
- **Unclear typed answers:** never block. If no answer is chosen and the typed text is obviously unusable (fewer than 3 characters, or no real letters), show one gentle inline nudge under the field ("Tell me a little more? Or tap an answer above.") and keep the page from turning once. Ask once, then move on: a second tap proceeds anyway. Subtler unclear answers are handled by the taste summary's code check and template fallback (§4f); an unusable answer is dropped quietly, and the rejection path (§4g) catches a miss.
- **Creative framing:** emoji-style prompts woven into the pools, about one per session.
- **Stateless:** no memory of users across sessions. The one exception is anonymous feedback events (§4i), which identify no one.

Full question wording and pools: [`question-bank.md`](./question-flow/question-bank.md).

### 4b. The recommendation engine

Built and grounded; see §5. The engine takes one input, the taste description, and returns picks that are real, retrieved, and checked.

**Engine additions required for the v0 product:**
- **Taste summary step (§4f):** answers → verified plain-language summary → engine input.
- **Reserves:** each run returns 3 picks plus 2–3 reserves, all grounded and verified the same way, so swaps are instant.
- **Exclude list:** reruns and swaps never return a book the user has already seen this session.
- **Widen mode:** deliberately varied picks for the final step of the rejection path.
- **Stage reporting:** the engine reports when it moves between its three stages (searching, choosing, double-checking), so the loading screen's three bars show real progress, never an estimate ([`design.md`](../design/design-system.md) §11).
- **Card-ready output:** see "Output format (stage I)" below.

#### Output format (stage I)

The contract between the engine and the screens. One format for every pick, whichever source it came from (catalog search, AI suggestion, Wikidata prize shelf, curated lists).

**Response shape:** `picks` (exactly 3) and `reserves` (2–3, same fields, grounded and verified the same way), preceded by the stage events above (searching, choosing, double-checking). Structured data only: no code fences, no raw model text, nothing the screens have to clean up. A grounding failure stays a clean 502 with no picks (§5c).

**Fields per pick** ("catalog" = the grounded pick's Open Library or Hardcover records; "final step" = written by the engine's last model step):

| Field | What it is | Required | From | Length | When missing |
|---|---|---|---|---|---|
| `title` | English display title, cleaned: no series or edition noise like "(Penguin Classics)". Always in English, even when the catalog has only the original (case 1's Обломов → *Oblomov*) | Yes | Catalog's English title; otherwise supplied by the final step | — | Never missing: the engine always supplies one |
| `originalTitle` | Title in the original language and script, e.g. Обломов; only when it differs from `title` | No | Catalog | — | Not shown |
| `subtitle` | Subtitle, on its own line | No | Catalog | — | Not shown |
| `author` | "First Last": no "Last, First", sensible transliteration, no stress marks | Yes | Catalog, cleaned | — | Never missing (grounded) |
| `year` | Original publication year, not the edition's year | No | Catalog | 4 digits | Year chip hidden |
| `pages` | Page count; also sets the book's thickness (design §10) | No | Catalog (edition) | — | Pages chip hidden; default thickness |
| `format` | "paperback" or "hardcover" | Yes | Catalog (OL `physical_format`, HC edition format) | — | "paperback" |
| `coverUrl` | Best cover after the fallback chain and fake-cover check (§5d) | No | Catalog / cover chain | — | Themed placeholder |
| `isbn` | ISBN for the link | No | Catalog (edition) | — | Open Library link |
| `findLink` | Bookshop.org with the ISBN; Open Library when there's no ISBN (§4c) | Yes | Built from `isbn` + config | — | — |
| `hook` | The short line on the revealed book | Yes | Final step | ~90 chars | — |
| `why` | Why it's for this reader | Yes | Final step | ~2 sentences | — |
| `story` | What the book is about, written from the catalog description; never invented plot | No | Final step, from catalog description | 2–3 sentences | Section hidden |
| `angleHeading` | Third detail-screen section's heading: what makes this book distinctive, written for this pick from its catalog records (e.g. "A hotel as a whole world"), not a fixed label; no comparisons to other books, media or genres and no claims about origins or reception (decision 2.26) | Yes | Final step | ~30 chars (about 5 words, 13.74) | — |
| `angleText` | That section's body: what makes the book distinctive, from its records | Yes | Final step | ~2 sentences | — |
| `mood` | One word, for the pre-reveal clue chip | Yes | Final step | 1 word | — |
| `headsUp` | "Good to know": a short note, only when the book touches something the reader asked to avoid; shown quietly, apart from the pitch (decision 2.26) | No | Final step | 1 sentence | Not shown |
| `source` | Where the book came from, in reader-friendly words, e.g. "International Booker longlist, 2019" | No | The source that supplied it; never invented | Short phrase | Not shown |
| `rarity` | Staff pick / First edition / Holy grail | — | Open question ([`decisions.md` §12](../decisions.md#12-open-questions-im-carrying)) | — | — |

**Fallbacks:**
- No cover → designed placeholder (themed, §5d).
- No pages → hide the pages clue chip; default book thickness.
- No ISBN → Open Library link; the commission line is hidden.
- No usable description → no `story`; the screen hides "The story".
- No year → hide the year chip.

**Today vs. this contract** (from `route.ts` and the Oct 17 traces; the build to-do list):
- ~~**High priority:** the response sends the full model message (`raw`, including thinking) to the client.~~ Done in fix PR 1 (Oct 21, decision 8.7): the response is `{ picks }` or `{ error: { code, message } }`, and nothing else leaves the server.
- ~~The response is `{ recommendations, raw }`, model text that's often fenced.~~ Done in fix PR 1: the final call is held to a JSON schema (structured outputs) and checked in code (decision 8.8 for lengths).
- Exactly 3 picks; no reserves.
- No stage events: one JSON response at the end.
- Fields today (fix PR 1): `title` and `author` (cleaned English, written by the final step), `hook`, `why`, `angleHeading`, `angleText`, `mood`, and `format` ("paperback" fallback). Every other field is `null`. `nonObvious` is gone (decision 8.9).
- Title and author are copied exactly from the pool, so catalog noise reaches the screen: case 1 returned "Обломов" by "Ива́н Алекса́ндрович Гончаро́в" (no English title, untransliterated, stress marks). The engine must supply an English `title` for every pick.
- The pick lookup (stage G) fetches only descriptions and subjects (plus Hardcover genres and moods), with no year, pages, format, cover or ISBN, and none of it is returned to the client.
- Catalog descriptions are raw blurbs (e.g. *Ladder of Years*: "A NEW YORK TIMES NOTABLE BOOKBALTIMORE WOMAN DISAPPEARS…"), so `story` has to be written, not passed through.
- **Build requirement:** the description check must cover the `story` text for every pick, not just flagged ones (decision 13.73). Today it runs only on gated picks (§5e).
- No `findLink`; the cover chain (§5d) isn't wired into the engine.
- Emoji echoed from the input; the description check's rewrite made *Los informantes* worse.
- Nothing supplies `source` yet (Wikidata and curated lists aren't built).

### 4c. The card UX

Each pick is revealed alone on its own screen, then all three are shown together; tapping one opens its detail screen (decision 13.8). Layouts: [`design.md`](../design/design-system.md) §3.

- **Reveal:** each pick arrives wrapped and is revealed by tapping the wrapped book. Before it is revealed, it shows three clue chips: year, page count, and a one-word mood. The engine's card-ready output (§4b) needs to supply these three values. Motion: [`design.md`](../design/design-system.md) §9.
- **Revealed pick:** shown as a 3D book ([`design.md`](../design/design-system.md) §10): cover image, title, author, and a one-line hook (why it's for you). Designed placeholder when there's no cover.
- **Rarity:** each pick shows a rarity tier (Staff pick, First edition, Holy grail). How a tier is assigned is an open question ([`decisions.md` §12](../decisions.md#12-open-questions-im-carrying)).
- **Detail screen:** cover, why it's for you, "The story" (a 2–3 sentence summary the engine writes from the catalog description, verified by the description check; left out when the catalog has nothing usable), a third section whose heading the engine writes per pick, and a "find this book" link. Layout: [`design.md`](../design/design-system.md) §10a. **No ratings in v0**: no reliable source is confirmed, and thin rating counts on obscure books work against the product.
- **"Find this book" link:** destination and affiliate tag are configuration, not code. v0: Bookshop.org (affiliate) → Open Library fallback when no ISBN. Amazon may be added later as a secondary option. A short commission disclosure is shown.
- **Per-book actions (on the detail screen):**
  - **Love it (👍):** recorded.
  - **Not for me (👎):** recorded, and reveals an optional "show me another" (swaps in a reserve). It doesn't auto-swap, so the user can still compare.
  - **Read it (already read):** swaps in a reserve immediately.
  - When reserves run out, the swap control becomes "none of these working?" → rejection path (§4g).

**Cover images:** see §5d.

### 4d. What "good" means

- **Impression over popularity.** Target books that leave a mark: quiet standouts you'd itch to recommend.
- **Penalize the bandwagon.** A pick fails if a well-read person would name it first for this exact request, whatever its fame or awards.
- **Range** across era, author, and genre.
- **Real and correct.** Every pick is a real, retrieved book, and its description matches that book.

### 4e. Evaluation

- **Rubric:** 6 dimensions (relevance, non-obviousness, range, real & correct, traceability, variety across sessions), fail / weak / good / excellent, scored against external sources. Test cases: [`eval-set.md`](../quality/eval-set.md). Findings: [`eval-log.md`](../quality/eval-log.md).
- **New for v0:**
  - **Taste summary fidelity:** about 10 answer sets, scored on two questions: was anything dropped, and was anything added?
  - **"Enough signal?" decisions:** cases for when to ask more vs. recommend. Cases 3, 7a, and 7b stop being single-message stand-ins once the flow exists.
  - **Real-world signal:** completion rate through the questions, 👍/👎 rates, and "already read it" rates, from anonymous feedback events.

### 4f. Taste summary

One small model call turns the question answers into a plain-language summary. That summary is both the engine's input and the text shown on the read-back screen, so editing the read-back edits exactly what the engine sees.

- **Rules:** include every answer, keep the user's own words for anything typed, add nothing they didn't say.
- **Code check:** confirms the anchor title, any typed text, the appetite level, and any turn-offs appear in the summary. On failure, retry once, then fall back to a plain stitched template. Never blocks the request.
- **Shown to the user only on the rejection path** (§4g), to keep the main flow fast.

### 4g. Rejection path

"None of these" leads to at most three reruns, then "start over":
1. **Clarify:** one tap ("too safe / too heavy / wrong mood / something else"). Rerun with that adjustment, excluding everything shown.
2. **Read-back:** "Here's what I heard" (the taste summary), editable. Rerun.
3. **Widen:** deliberately varied wildcard picks. The clean exit.

Each rerun is a full engine run (a full wait).

### 4h. Loading and error states

- **Loading** (speed targets live in the [readiness bar](../quality/readiness-bar.md)): the user's answers reflected back in their own words, then rotating author facts, then the cards. Reflect-back quotes real answers, specific enough that it couldn't describe just anyone.
- **Author facts:** a curated library of about 50–100 facts about well-known and historic authors, each verified once against a cited source, shuffled, never repeated within a session. Not tied to the request. (Famous-only vs. a mix with lesser-known authors: undecided.)
- **Errors:** "Something went wrong, try again," with all answers kept. Covers the engine's grounding failure (502), catalog outages, a model-call failure that remains after one retry (`upstream_error`), an unexpected failure in our own code (`internal_error`, 500; decision 6.29), and requests that run too long.

### 4i. Feedback and logging

Anonymous events (question completion, 👍/👎, already-read, swaps, reruns) are stored in a small hosted data store, which also replaces the file-based logs the engine writes today. No user identity, no profiles.

### 4j. Visual design

- **Direction:** vibrant, storybook feel; simple layout and flow, with the visual budget spent on rich moments (the card reveal, the button "pop"). One consistent theme across every screen (Flag B).
- **Principles:** one question per screen; large tap targets; every tap gets a response; book covers wherever possible (including autocomplete); the appetite question as something visual; progress shown as momentum, not "2 of 5"; mobile first.
- **Process:** a visual design pass (mockups of the question screens and cards together) before any screen is built.

### 4k. Supporting pages

A short "How it works" page, linked from the footer, explaining the approach and linking to [`decisions.md`](../decisions.md).

---

## 5. Data & sources — RESOLVED

**Grounding is required.** The model repeatedly drew from a narrow internal pool of "go-to" titles across very different inputs, and prompt changes didn't fix it. Every pick now comes from real catalog candidates.

**Pipeline:** Open Library search (model-driven, §5b) and Hardcover tag pool (fixed pre-fetch, §5f) → merge (§5g) → model picks → grounding check (§5c) → catalog lookup and description check (§5e).

### 5a. Architecture — tool-based retrieval

Retrieval is a tool the model calls (Anthropic tool use), not instructions embedded in the prompt. This keeps `SYSTEM_PROMPT` about taste judgment and lets the model re-search when results are thin.

- `lib/tools/`: one file per tool (definition schema + implementation), with a registry in `index.ts`.
- `SYSTEM_PROMPT` references tools by name and intent only.
- New tools follow the same pattern without re-deciding it.

### 5b. Open Library — the `search_books` tool

- **Inputs:** a short keyword query and one or more subject slugs. Subjects are fetched in parallel (multi-subject fan-out) and merged with the search results.
- **Retrieval weight:** subject lists carry the pool. Open Library's free-text search matches words, not taste (implicit AND across terms, keyword matches like "cult novel" returning *1984*), so it's deprioritized: still called, but it contributes very little.
- **Loop cap:** at most 3 search rounds; the 4th model call omits the tool, forcing an answer.
- **No pool size cap.** Cost is small at this scale; dilution is handled by the shuffle.

### 5c. Grounding enforcement

- **Prompt:** `search_books` must be called, and all 3 picks must come from the retrieved pools, even a small one. No fallback to the model's own knowledge.
- **Code:** `lib/merge/pickGrounding.ts` checks every pick against the pools the model was shown, using a tolerant key (title up to the first colon or parenthesis + author last name, Unicode-folded; an empty title or author never matches). A miss or unparseable answer retries the whole generation (max 3 attempts), then returns a clean 502. Never an ungrounded pick.
- **Thin pools** too small for 3 valid picks fail closed (the 502). A recovery path is not designed.

### 5d. Cover images

Covers are their own gated workstream: nothing moves toward launch until real covers pass a reveal check. Research: `experiments/cover-research/summary.md`.
- **Sources:** Open Library → Hardcover (only with a strict title + author match) → Google Books (needs a free API key; not yet tested) → themed placeholder (§4c).
- **Fake-cover detection (required):** labelled stand-ins ("This is not the actual book cover") and Project Gutenberg auto-generated covers count as no cover.
- **Enhancement:** each cover is upscaled 2× with a faithful upscaler (EDSR-style: sharpens existing detail only, never redraws; text must stay intact). It runs on a hosted GPU while the loading screen runs. If it isn't ready in time, the original is shown and the enhanced version is saved for next time.
- **Card bank:** stores each book's best cover, enhanced version, colours and fake-cover flag, so each book is processed once. Commonly picked books are pre-filled before launch.

### 5e. Post-selection verification of pick descriptions

Grounding proves each pick is a real, retrieved book, not that its description matches that book.
- **Lookup:** each final pick's catalog records are fetched by the IDs carried internally through the merge (Open Library work key, Hardcover book ID; never shown to the model). Parallel, 5-second timeout each, never fails the request. The same data feeds the cards.
- **Gated check:** only a pick whose catalog subjects mark it as criticism of its genre ("history and criticism" / "criticism and interpretation") gets checked. One Haiku call rewrites its description only if it contradicts the catalog facts; any failure keeps the original. Everything else passes through unchanged. An ungated check was rejected after it corrupted accurate descriptions on fresh picks.

### 5f. Hardcover — the tag pool

A second, taste-shaped pool built from reader-applied tags. Fetched once per request, in parallel with the Open Library loop, not as a model-invoked tool.
- **Tag mapping** (`lib/hardcover/mapTasteToTags.ts`): one model call maps the taste description to up to 4 tags from a cleaned 153-tag vocabulary. The model sees tag names only, shuffled, never usage counts.
- **Vocabulary cleaning** (`tagExclusions.ts`): excludes disguised review-form answers (Loveable/Unloveable Characters, Character/Plot driven, fast/medium/slow-paced) and personal shelf labels ("to-read", "Kindle").
- **Pool prep** (`preparePool.ts`): rank by tag-match relevance (never by popularity), require at least 2 matched tags (`RELEVANCE_FLOOR = 2`), keep up to 30 (`WORKING_POOL_SIZE`), shuffle.
- **Failure handling:** a missing token, API error, or no matching tags silently degrades to Open Library only, logged by category, never shown to the user.
- **Known limitation:** a tag can be misread across categories (e.g., "slow burn" is a romance trope, not pacing). One confirmed case; accepted and documented.

### 5g. Merge — what the model sees

`lib/merge/mergeCandidatePools.ts`:
- **Dedup:** exact match on normalized title + author last name (not fuzzy). A book in both catalogs is merged, keeping both sources' data. Hardcover reader count is used only to break ties on which record is canonical.
- **Supplement, not filter:** Hardcover adds candidates; it never re-ranks Open Library's.
- **Shuffle** the full merged pool.
- **What the model sees:** title, author, and subjects only (`toModelPool`). Catalog source, IDs, scores, and rank positions stay internal. Subject formats still differ by catalog (Hardcover plain words, Open Library slugs); normalizing them isn't justified by the evidence so far.
- **Typical split:** roughly 87% Open Library / 13% Hardcover. An estimate, not a target.

---

## 6. Roadmap (after v0)

- **Shelves** (read / want-to-read) and **profiles**. v1.
- **Returning-user persistence**, including anti-repeat across sessions. v1, alongside profiles.
- **Writing-style signal** from reader reviews (needs an extraction step). v1 candidate.
- **Beli-style pairwise ranking.** Pure algorithm, not AI. Later.
- **Goodreads / tracking-app import.** Later; verify feasibility first (Flag C).
- **Gamified visual prompts and bespoke illustration.** Later.
- **Keep the question flow fresh:** reactive one-line bridges that respond to the last answer; growing and seasonal question pools; pruning questions using skip/abandon and liked-pick data; new formats later (choose by cover, a swipe deck of covers, dragging books onto a shelf); not repeating questions for a returning visitor, stored on their device only. Expand the question base once all themes are complete.
- **Card collection:** once a user marks a book as read, its enhanced card joins their collection.
- **Larger cover sources:** test Google Books (with a key) and Apple Books for larger cover images.
- **Monetization:** v0 ships a configurable affiliate link (§4c). Anything beyond that waits on the "launch vs. portfolio piece" decision.

---

## 7. Flags

**Flag A — the core conviction fights how LLMs behave by default. [most important]** An LLM asked for book recommendations gravitates toward generic, predictable picks: the first title anyone would think of for the request. The goal is the most interesting and relevant books for this reader, familiar or not; obscurity is one possible angle, not the aim (decision 4.5). Solving that visibly is the point of the project. Current levers: grounding in real catalogs (§5), bias controls in code (§5b, §5f, §5g), the "first-guess" test for non-obviousness (§4d), and evals that measure it (§4e).

**Flag B — "rich visuals" vs. "simple interface."** Resolved: simple layout and flow, rich moments (§4j).

**Flag C — Goodreads import may not be feasible.** Goodreads closed its public API to new developers. Verify before promising import; alternatives are export files or manual add.

---

## 8. Build plan (v0)

1. **Foundation:** choose hosting and confirm its request-time limit (engine runs take up to ~2 minutes); add a monthly spend cap. (Hosting: Vercel Hobby, done Sept 30.) The hosted data store for logs and the rate limit are deferred to just before public launch.
2. **Visual design pass (in progress):** mockups of the question screens and cards together (§4j). Design system: [`design.md`](../design/design-system.md).
3. **Results:** cards, loading screen, error states; engine reserves and card-ready output.
4. **Question flow:** backbone and follow-ups, anchor autocomplete, taste summary with its check and eval set, the "enough signal?" call.
5. **Feedback loop:** per-card actions, rejection path, exclude list, widen mode, feedback logging.
6. **Speed:** set a latency target and trim the engine to meet it, measured on the deployed setup.
7. **Launch polish:** mobile pass, author-fact library, "How it works" page, eval expansion, animations.

## Still open

- Exact wording for each phrasing pool beyond the drafts in `question-bank.md`.
- The "confidence isn't improving" guardrail threshold; needs usage data.
- Author facts: famous authors only, or a mix with lesser-known ones.
- Engine-level open questions: [`decisions.md` §12](../decisions.md#12-open-questions-im-carrying).
