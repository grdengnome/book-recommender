# lib/engine/: the recommendation pipeline

Loaded when you work in this folder. **Update this file in the same PR as any change to how the pipeline works.** The rules in the root `CLAUDE.md` apply in full; this file adds the map and the engine-specific detail.

## Shape

`recommend()` in `recommend.ts` runs the whole pipeline and can be called without a web request (tests, scripts, future routes). The route `app/api/recommend/route.ts` only checks the request and the AI configuration, then calls it (14.5).

- **Input:** a taste profile (`{ profile }`, decision 2.24) or the legacy `{ tasteDescription }` paragraph. The route refuses anything that isn't JSON or is over 96 KB (`app/api/recommend/requestBody.ts`): a declared size over the limit before reading, otherwise by counting bytes as they arrive.
- **Output:** `{ picks }` (spec §4b), or `{ error: { code, message } }`.
- **Nothing else leaves the server:** no model message, no thinking, no pool strings or IDs (8.7).

| Folder | Stage | Key detail |
|---|---|---|
| `profile/` | Reads the reader | Slot settings as data (`slots.ts`); `validateProfile.ts` checks untrusted input and returns a cleaned copy (invisible characters removed by `profile/readerText.ts`, repeated choices dropped); `renderBrief.ts` writes the reader brief in plain code, with reader text quoted, never as instructions. The legacy paragraph is quoted the same way (`renderParagraph`), always on, with no setting (10.14). Spec: `docs/product/question-flow/taste-profile.md` |
| `sources/openlibrary/` | Retrieval: breadth | The `search_books` tool; its input is limited in code (`limitSearchInput`). The model gets up to 3 search turns, then a 4th call with no tools forces the answer (5.5). Subject lists are cached 24h; every call times out at 5s (6.11) |
| `sources/hardcover/` | Retrieval: taste | One model call maps taste to reader tags (names only, shuffled), then one fixed pool fetch, in parallel with Open Library. Dropped if it's not back within 5s (6.4, 7.4) |
| `pool/` | Merge and guard | Merge, dedupe and shuffle; the length filter (`lengthFilter.ts`, 2.25); the grounding check (`pickGrounding.ts`, 5.6) |
| `picks/` | Choosing | The selection call is streamed; each pick's later work starts as it arrives (8.11), for the first 3 picks only. Choosing and writing are separate calls (8.10) |
| `cards/` | Writing | One card per pick from its catalog records; claims must agree with them, and a real gap gets a heads-up (2.26). One shortening call for an over-limit field (8.8) |
| `sources/bookMatch.ts`, `sources/pageCounts.ts` | Shared helpers | Title and author matching is **shared with the eval judge**: a change here changes grading too, so it needs the eval-methods expert and `evals/check-lookups.mts`. Page counts feed the length filter |
| `verify/` | Checking | Looks up each final pick in its catalog and checks flagged descriptions (8.2, 8.3) |

## Engine-specific rules

- **Settings, not code edits, change behaviour:**
  - `ENGINE_SEARCHES_PER_ROUND` sets the search cap (6.15).
  - `ENGINE_SUBJECTS_PER_SEARCH` sets the subjects cap (6.30).
  - `ENGINE_SELECTION` chooses the selection version (6.13).
  - Every number that will be tuned lives in a settings or data file.
- **Retries:**
  - A model call that fails temporarily retries once, honouring Anthropic's `x-should-retry` and `retry-after`. It never retries a spend-cap error or a request rejected as wrong (6.29).
  - A failed grounding check reruns the whole generation, at most 3 attempts (5.6).
- **A change to what the engine sends** shows up in the golden test. Review the diff; never refresh it blind.
- **A log line that names books or a reader's searches goes through `bookLog`** (`lib/trace/heldOutQuiet.ts`), which withholds it for held-out requests (`heldout-` eval tags), as does the local search log; detail that can quote model text (a rejected attempt's reasons) goes through `quietDetail`. Errors and counts print as usual (3.28; `tests/heldout-quiet.test.mts`).

## Selection versions

- **`current`** is the default and **the eval control**. The book index has to beat it, on the same readers and the same day, before it switches over at index stage 12 (6.21). Don't remove or change it until then.
- **Versions B (`profile`) and C (`shortlist`)** lost round 1 (6.16). They aren't the control, and nothing is measured against them.
  - They stay behind `ENGINE_SELECTION` (Grim, Nov 30). *Until:* index stage 12, when they're removed along with the old search path.
  - C's rule, that the final choice also sees descriptions and moods, is not a general rule.
  - Don't build on B or C.

## Where this is heading

The book index replaces live retrieval: code builds a ~40-book shortlist from the index and the model only chooses (6.25). The model's view and the judge's view become allow-list files, checked by a "never" test (6.26). Build order and gates are in `docs/engineering/book-index-design.md` (Part 6). Until index stage 12 switches over, today's pipeline stays as the eval control (6.21).
