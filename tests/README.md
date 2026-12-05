# tests/

> **Status:** Living · Automatic checks, run on every pull request by GitHub Actions (`.github/workflows/checks.yml`). Last updated Dec 5, 2026. Every test file must be listed here; `claude-md.test.mts` checks.

Run them all with `npm test`, or everything GitHub runs with `npm run check` (type check + lint + tests). Every test runs offline: no API keys, no network, no spend.

| Test | What it protects |
|---|---|
| `ai-gateway.test.mts` | Every AI job has a slot with a known, priced model; an override setting changes only its own job and a bad one falls back; a missing key is reported before any call; nothing outside `lib/ai/` talks to a provider or names a model |
| `card-evidence.test.mts` | Every card gets Hardcover's evidence, and only for the right book (decision 2.26): a same-title book by another author never feeds a card; thin records get a note forbidding claims about feel; a repeated pick isn't searched again |
| `card-honesty.test.mts` | Cards are honest (decision 2.26): described from the records first, no claim beyond them, a real gap with the reader's ask gets a heads-up, the avoid list reaches the writer as data, the writer's private notes never reach the reader |
| `claude-md.test.mts` | Every `CLAUDE.md` stays true (decision 11.15): named paths, settings and decisions exist, no superseded decision is cited, every temporary guardrail has an end, the root file stays within 150 lines; living docs cite no superseded decision; this table lists every test; the docs map links every README and `CLAUDE.md` |
| `engine-direct.test.mts` | The engine can be called directly, without a web request: `recommend()` returns the same answer as the route |
| `engine-golden.test.mts` | A refactor changes nothing the outside world sees: every request the engine sends (address, headers, timeout, body) and its response match the saved copy in `golden/engine-requests.json`. A deliberate change refreshes the copy with `UPDATE_GOLDEN=1 npm test`, and its diff is reviewed in the PR |
| `eval-cases.test.mts` | Every eval case set in `evals/cases/` is well-formed (unique ids, required fields, rubric dimension names, profiles valid), so a typo is caught before a paid run |
| `eval-scoring.test.mts` | The readiness scorecard computes what the bar says: length checked from page counts, every gate and bar at its threshold, each run and doorway separately, the plain-Claude comparison, judge agreement, and a review page that hides scores and escapes book text; a failed lookup is a miss until rerun; speed is tracked, not gated (3.18); the judge's verdicts pair one-to-one with checks in any language; an avoid rule mentioning pages isn't the length rule; scoring stops at its spend cap |
| `grounding.test.mts` | Every pick must come from a pool the model was shown; accents, subtitles and non-Latin names still match; an empty author is never a wildcard |
| `input-limits.test.mts` | Every input has a limit and a bad request never reaches a model or a catalog: JSON only, at most 96 KB (counted as it arrives), the paragraph capped and quoted as data, invisible characters removed, choice lists no longer than their choices, a plain eval tag, at most 4 distinct subjects per search (decision 6.30), card work for the first 3 picks only, a generic message for a missing key. The largest real profile still fits |
| `length-filter.test.mts` | A reader's length request is enforced in code before the model chooses (decision 2.25): only books that fit reach the model, 15% leeway at each edge, the judge uses the same range, and fewer than 3 fitting books gives a clear answer at once |
| `length-overflow.test.mts` | A card field over its length limit never fails a request (decision 8.8): a failed or rule-breaking shortening keeps the original text; a faithful one is used |
| `length-overflow-engine.test.mts` | The same rule where the engine calls it: an over-limit card with a failed shortening still returns three picks with the original text, one shortening call, no rerun |
| `merge.test.mts` | Books found in both catalogs appear once with both IDs; the model sees only title, author and subjects; nothing is silently dropped |
| `model-call-reliability.test.mts` | Model calls recover from drops and stalls (decision 6.29): a temporary failure retries once while time is left, a rejected request doesn't, a silent stream is cut off, and any remaining failure ends in the clean error body |
| `page-counts.test.mts` | Page-count lookups fail closed (decision 2.25): ebook and audio counts are unknown, failed or empty replies aren't remembered, big batches go out together, Hardcover fills gaps |
| `selection-versions.test.mts` | The selection versions behind `ENGINE_SELECTION` (decision 6.13): today's version is the default; B and C keep the grounding rules; the per-turn search cap holds (decision 6.15) |
| `taste-profile.test.mts` | The reader brief is written word for word as specified; empty slots are left out; reader text can't close its tags; bad profiles are refused; the route sends the brief to the engine |
| `trace-equivalence.test.mts` | The debug trace only watches: model inputs, catalog requests and the response are byte-identical with tracing on and off; no secrets in the trace; never writes on Vercel; a trace's file name keeps the eval tag's dots, so the eval runner finds it |

`support/offlineEngine.ts` runs the real engine with canned catalog and model replies (no network, seeded shuffles); the engine-level tests share it. `support/resolve.mts` lets Node's built-in test runner load the app's TypeScript the way Next does. Feature-specific tests will live inside their feature folder (`features/<name>/`) once those exist; this folder holds cross-cutting checks such as contract tests.
