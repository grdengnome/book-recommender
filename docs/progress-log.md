# Progress Log

> **Status:** Living · One entry per session, oldest first.

Running session-by-session log of what happened, what was decided, and what's next. Added to each time this project gets picked back up — see the bottom entry for where to start next.

---

## July 4, 2026 — Repo & dev environment setup

**Status:** Planning fully done; repo and dev environment now exist and are verified working.

**What happened:** Created the public repo, pushed the starter pack (`README.md`, `CLAUDE.md`, `.gitignore`, `/docs`), scaffolded the Next.js app via Claude Code inside a GitHub Codespace (TypeScript, Tailwind, App Router, ESLint), installed dependencies (368 packages), verified `npx next build` completes without errors.

**Nothing product-specific built yet** — no recommendation logic, no UI, no API calls. Pure scaffold.

**Next:** Prove the core recommendation loop works at all — the single most important open question in the whole project. Hardcode eval test case #1, call the Anthropic API using the taste rules in `spec.md` Section 4d, log the raw output. No UI yet.

---

## July 5, 2026 — First successful recommendation loop test

**Status:** Core recommendation engine works — biggest milestone so far.

**What happened:** Built `app/api/recommend/route.ts` — takes a taste description, applies the Section 4d taste rules, calls the Anthropic API, returns real recommendations. Fixed a real bug along the way: the code was grabbing a "thinking" response block instead of the actual text block. Ran test case #2 (anti-mainstream profile) — 3 recommendations came back that looked good on a first read. Also reworded eval cases #2 and #9 to remove hidden bias.

**Caveat:** "looked good at a glance" ≠ scored against the rubric. That hasn't happened yet.

**Next:** Score case #2 properly against all 6 rubric dimensions. Then run the other 9 test cases.

---

## July 7, 2026 — First full 10-case eval run

**Status:** All 10 eval cases run against the live engine; results saved, not yet scored.

**What happened:** Found and fixed a real technical bug — `max_tokens` was set to 1500, and the model's internal "thinking" was eating most of that budget, leaving too little room to finish the JSON response. 6 of 10 cases came back truncated on the first pass. Bumped to 4000, reran — all 10 came back clean. Also caught a prompt-level bias problem: the system prompt had personal touchstone books (*Stoner*, *The Uncool*, *Project Hail Mary*) baked in as literal calibration examples, which risked nudging every recommendation toward those specific books. Removed them, and softened an overcorrection where the prompt said "never" recommend bestsellers (the real issue is defaulting to a pick *because* it's safe, not popularity itself). Labeled this **Prompt v2**. All 10 outputs saved to `docs/quality/results-history.md`.

**Caveat carried forward:** cases 3, 7a, 7b test adaptive-questioning and rejection-path behavior that doesn't exist yet in this single-call version. Their scores are single-turn approximations, not real tests.

**Next:** Actually score all 10 against the rubric — the data exists, the judgment doesn't yet.

---

## July 10, 2026 — Eval scoring: two problems found

**Status:** All 10 Prompt v2 cases scored against the 6-dimension rubric, using external grounding (Goodreads, award records, Wikipedia, general reception) instead of gut-feel.

**What the scoring found:**
1. **Narrow internal pool.** *So Long, See You Tomorrow* (Maxwell) recurred across cases 1, 2, and 6; *Convenience Store Woman* (Murata) across cases 3, 5, and 7b; *Independent People* (Laxness) across cases 1 and 6 — structurally different inputs, not just similarly-worded ones. Checked whether this was a test-design artifact (cases worded too similarly) and largely ruled it out: case 6 (hard genre turn-off, morally-complicated-characters framing) shares little surface wording with case 1 (mood/texture framing) or case 2 (explicit anti-mainstream framing), yet converges on the same titles anyway. Points to the model drawing from a fairly small internal "quiet literary fiction" pool. Already tried removing the named calibration examples in Prompt v2 — didn't eliminate it, so prompt wording alone won't fix this.
2. **Awards mistaken for non-obviousness.** Cases 6, 7b, 8, 9 scored weak on non-obviousness specifically because the picks were prize-winners or adaptation-famous: *Disgrace* (Booker Prize, contributed to Coetzee's Nobel), *Lincoln in the Bardo* (Booker Prize, #1 NYT bestseller), *The Sympathizer* (Pulitzer Prize, 2024 HBO adaptation), *Black Hawk Down* (bestseller, major film adaptation). The model was treating critical/awards fame as a sign of quality rather than another kind of "safe, expected" pick. Confirmed this needs a different fix than problem #1: a bigger candidate dataset would still contain Booker and Pulitzer winners, so broader grounding wouldn't resolve this on its own — it's a definition problem in the prompt's instructions, not a breadth problem in the data.

Everything else — relevance, traceability, real-and-correct — scored excellent or good across all 10, no hallucinated titles.

**Agreed plan:** Step A — quick award-bias prompt fix, re-run as Prompt v3. Step C1 — separately, research and decide whether v0 actually needs external grounding to fix problem #1. Step C2 — build it, only if C1 says yes.

---

## July 12, 2026 — Section 5 grounding decision resolved

**Status:** The biggest open architecture question in the spec is resolved and documented.

**What happened:** Two separate commits. First, the Prompt v3 award-bias fix (major awards aren't automatic evidence of non-obviousness) plus its full 10-case eval re-run. Second, `docs/product/spec.md` Section 5 rewritten from an open question into a resolved decision: yes, grounding is needed — backed by the July 10 eval evidence, not a guess. The fix is a **tool-based architecture**: a `search_books` tool (Anthropic tool-use) that merges Open Library's Search API and Subjects API into one real candidate pool, shuffled and stripped of ranking metadata before the model ever sees it, to prevent position bias from recreating the same "safe default" problem in a new form. Built on a general `lib/tools/` pattern designed for future tools, not a one-off.

**Nothing built yet** — this was a decision-and-documentation session only.

**Next:** Build the `search_books` tool. Fully specified in `spec.md` Section 5 — this is implementation, not a new design call.

---

## July 13, 2026 — GitHub identity migration

**Status:** Repo moved to a pseudonymous identity, unrelated to the product work above.

**What happened:** Changed GitHub username to `grdengnome` to establish a build-in-public identity separate from real name/identity. Enabled email privacy settings. Used `git filter-repo` to rewrite all 11 existing commits, replacing the real email with the GitHub noreply address, and force-pushed the rewritten history. Verified via `git log --format='%ae'` that all commits now show the noreply address. Repo stayed public throughout.

**Next:** Back to the product work — build the `search_books` tool (see July 12 entry).

---

## July 29, 2026 — `search_books` tool built

**Status:** The `search_books` tool from spec.md Section 5 exists and its core mechanics are verified against live data. Not yet wired into the live recommendation call.

**What happened:** Built `lib/tools/searchBooks.ts` and `lib/tools/index.ts`, following the `lib/tools/` pattern from spec 5a — `searchBooks.ts` exports the Anthropic tool-definition schema and the implementation function, `index.ts` is a central registry (`toolDefinitions`, `callTool`) so a future second tool only needs a new file. Both Open Library API calls (free-text `/search.json` and controlled-vocabulary `/subjects/{subject}.json`) are called and merged every invocation, not just one or the other. Verified the merge/dedupe by work ID (or title+author) is byte-for-byte clean: one test run came back 101 candidates in, 101 unique keys out. No hard cap on pool size, per spec. Verified the Fisher-Yates shuffle is real, not cosmetic, by diffing the tool's output order against the raw, unshuffled Subjects API order — completely different sequences. Confirmed ranking metadata is stripped before the model ever sees a candidate: only title, author, and up to two subject tags survive. Updated `SYSTEM_PROMPT` in `route.ts` per spec 5c to reference the tool by name and intent only ("you have a search_books tool, use it to ground recommendations...") — no retrieval mechanics re-explained as prompt text.

**Real-world finding, not a code bug:** Open Library's free-text search is stricter than spec 5b assumed. Confirmed directly against the live API: a long, descriptive query returned zero hits, while short queries returned results but could be off-topic (one short query's only `/search.json` hit was a philosophy textbook, not fiction). Adjusted the tool's `query` field description to nudge toward short keyword phrasing rather than full sentences, since that's what the live API actually rewards. Left as a description-level nudge, not app-code query rewriting — query construction stays the model's judgment call, per spec 5a.

**Also caught, but not actually fixed:** a real personal email (`[email removed]`) is hardcoded into the `USER_AGENT` string in `searchBooks.ts` (line 7). Searched the repo for other occurrences (none found), but — despite the commit message for `060d6e3` implying it was replaced before committing — it was not: `git log -p` shows no commit ever touched that line after it was introduced, and it's still present verbatim in the code at the tip of `main` as of this entry. This is live in a repo the July 13 entry describes as public. Needs to be swapped for a placeholder/non-identifying contact string as the first thing next session, before any other work.

**Deliberately not done:** `route.ts`'s actual API call still doesn't pass `tools` or handle a `tool_use` round-trip — the tool exists and was verified standalone, but isn't wired into the live recommendation flow yet.

**Next:** Wire `search_books` into `route.ts` — add `tools` to the API call, handle the `tool_use`/`tool_result` loop, let the model call it (possibly more than once) before returning final recommendations. Then re-run the eval set with real grounding active.

---

## August 1, 2026 — `search_books` live in the recommend call; full eval re-run

**Status:** Grounding is no longer standalone-only — `search_books` is wired into the actual `/api/recommend` request path and confirmed working against live traffic. Full 11-case eval set re-run against it; raw output captured, rubric scoring deliberately deferred.

**What happened:** First, fixed the hardcoded personal email flagged in the July 29 entry above — replaced the literal address in `searchBooks.ts`'s `USER_AGENT` string with a repo URL, confirmed the fix against the current line before committing, committed it on its own. Then wired `search_books` into `app/api/recommend/route.ts`: added `tools: toolDefinitions` to the request, and a loop that handles `tool_use` responses by dispatching to `callTool`, appending `tool_result` messages, and re-calling the API. Capped the loop at 3 `search_books` rounds — the 4th call omits `tools` entirely, which structurally forces a final text response rather than relying on an instruction the model could ignore. A failed or malformed tool call is caught and turned into a `tool_result` error rather than crashing the request, so the model can react instead of the request 500ing. `SYSTEM_PROMPT` text itself is unchanged — the tool-reference paragraph added back in the `search_books`-build session already covers what spec 5c asks for.

Smoke-tested live before the full eval run: one taste description came back with real, grounded picks and ~19k input tokens, consistent with a real shuffled candidate pool actually being returned by the tool (not just the tool existing unused).

**Full eval run:** all 11 cases from `docs/quality/eval-set.md` (1 through 10, including 7a/7b) run against the now-live tool-wired endpoint, using the same literal input text as the Prompt v2/v3 runs. All 11 came back `stop_reason: end_turn`, no errors, no truncation. Input token counts ranged 6,140–25,343 per case — again consistent with the tool actually firing on every case, not intermittently. Raw output (every title, author, `why`, and `nonObvious`) saved to `docs/quality/results-history.md` under a new entry explicitly labeled as **raw output, not yet scored against the rubric**.

**Checked directly against the July 10 "narrow internal pool" finding:** of the three titles named there, "So Long, See You Tomorrow" and "Independent People" don't appear anywhere in this 11-case run (previously in 3 and 2 cases respectively), and "Convenience Store Woman" appears only once, in the same case (7b) it recurred in before (previously in 3 cases). Real reduction, not noise — grounding appears to be doing genuine work against that specific problem.

**New finding, logged separately in `docs/quality/eval-log.md`:** the underlying pattern wasn't eliminated, just relocated. "Satantango" / "Sátántangó" (Krasznahorkai) shows up in both case 3 (vague "just something good" input) and case 8 (granular-place/moral-ambiguity input) — two structurally distinct prompts, in the same run. Same shape of failure as the original finding, different title. Next thing to investigate, not yet acted on.

**Deliberately not done:** full 6-dimension rubric scoring of this run. That takes real per-case reading time and external grounding (same as the July 10 scoring session), and there wasn't room for it tonight — explicitly deferred to next session rather than rushed.

---

## August 2, 2026 — Non-obviousness rule reframed (Prompt v4); narrow-pool finding reframed as a general tendency

**Status:** The award-bias non-obviousness fix is proven via re-scoring. A separate, pre-existing narrow-pool problem is now understood more precisely, but is not fixed — same open status as before, better diagnosed.

**What happened:** Full 6-dimension rubric scoring of the 2026-08-01 tool-wired eval run found that Prompt v3's award-bias rule (rule 3) was only partially working: it correctly stopped the model from citing named literary awards as evidence of non-obviousness, but the same underlying pattern — reaching for a famous/expected pick and describing it as overlooked — resurfaced through gaps the rule's specific wording didn't cover (non-Booker/Pulitzer/Nobel/NBA awards, undisclosed prize status, plain canonical fame) in cases 6, 8, 9, and 10. Separately, case 9's *Say Nothing* pick justified itself with a reception claim ("often gets overshadowed by flashier true-crime picks") that's factually false — it's one of the most decorated narrative nonfiction titles of the last decade.

Rewrote SYSTEM_PROMPT rule 3 in `app/api/recommend/route.ts` (commit 6799dc8) around a different test: would a well-read reader already expect this pick for this specific request, independent of whether it's decorated. Also tightened the `nonObvious` field instructions to stop the model asserting reception/fame claims it isn't confident are accurate. No other prompt text changed.

Re-ran all 11 `eval-set.md` cases against the new prompt and rescored. **Confirmed fixed:** cases 6, 9, and 10 — the specific offending titles from the prior run (*Disgrace*, *Say Nothing*, *We Have Always Lived in the Castle* / *The Little Stranger*) are all gone, and the replacements hold up under the corrected test itself, not just the old rule's literal wording. Case 8 improved (*Satantango* gone) though one prior title persisted. Case 7b (widen escalation) didn't move — same partial-widen problem as before, likely needs the actual widen mechanic (not yet built, per CLAUDE.md) rather than more prompt tuning.

**Narrow-pool finding, reframed:** While re-scoring, found *The Memory of Love* (Forna) clustering across 4 of 11 cases in the new run — a bigger version of the narrow-pool problem tracked since July (previously: 3 fixed titles recurring 2-3x each; then *Satantango* recurring 2x after grounding). Reran the identical 11 cases a second time against the identical prompt (no changes) specifically to check whether this was a one-off. It wasn't: *The Memory of Love* clustered again (3 of 11 cases, landing in the same two case slots — 6 and 8 — both times), and two more titles neither previously flagged also clustered within that single run (*The Garden of Evening Mists*, *The Informers*). Conclusion: the magnitude of the clustering (4-5 of 11 cases per run) is stable, but the specific titles involved rotate between otherwise-identical calls — this is a general tendency, not a fixed offender list. Full detail in `docs/quality/eval-log.md`.

**Also found, not investigated:** one of the two reruns produced an empty final response for case 5 (valid HTTP 200, `stop_reason: end_turn`, but the model spent nearly its entire output budget on the `thinking` block and returned no text, well under the 4000-token cap). Retried once and got a clean response. Single occurrence — logged in `docs/quality/eval-log.md`, not chased further tonight.

**What's proven vs. not:** The non-obviousness/award-bias fix is proven — re-scored against real cases, holds up under the corrected test, not just the old rule's letter. The narrow-pool problem is documented more precisely than before but not fixed — same open status as before tonight (Section 5 grounding reduced it but didn't eliminate it), now understood as a general tendency rather than something chaseable title-by-title. The case 5 empty-response incident is a new, distinct, unsolved observation — flagged, not diagnosed.

**Next:** Narrow-pool problem needs an architectural look, not another prompt patch — a third rerun with results logged would help confirm whether the clustering rate itself (4-5 of 11 cases per run) is stable, which would strengthen the case for revisiting Section 5's grounding approach rather than treating this as prompt-fixable. Case 5's empty-response incident needs more occurrences before it's worth investigating — watch for recurrence.

**Next:** Score all 11 cases from this run against the 6-dimension rubric in `docs/quality/eval-set.md`. While doing that, keep an eye on whether "Satantango" recurring across cases 3 and 8 is a one-off or a real residual narrow-pool pattern — may need more eval cases or more runs to tell the difference from noise.

---

## August 4, 2026 — Narrow-pool root cause found; free-text search abandoned; recurring date-label bug fixed

**Status:** The narrow-pool clustering problem tracked since July has a confirmed root cause and a clear next direction. A separate, unrelated bug — session dates silently landing one day ahead of local time — was caught, diagnosed, and fixed this session.

**What happened:** Extended `search_books`'s temporary diagnostic logging to capture full pool contents (title + author), not just size, and ran a narrowed 4-case eval (cases 3, 4, 6, 8) to get pool-content evidence fast rather than a full 11-case run. Reconstructed per-source attribution for every logged call (`scratchpad/pool-source-attribution.json`) by re-querying each call's `query` and `subject` separately and matching the results against the logged pool. Confirmed the narrow-pool clustering is a retrieval-breadth problem, not a model-selection bug: cases 3 and 8 both guessed `subject="literary_fiction"` off very different free-text queries, and Open Library's `/subjects/{slug}.json` endpoint returns a static, near-identical listing regardless of the free-text call — it supplied 99–100% of both pools while free-text search contributed ~1%, and the repeated title (*The Memory of Love*) came from the subject endpoint in both cases, not from the model reaching outside its shown pool. Full detail in `docs/quality/eval-log.md`.

That result pointed at free-text search as the weak link, so tested directly whether it's fixable. Tried literal/concrete query rewrites against the queries that returned near-zero hits tonight — no real improvement (9 of 12 rewrites still returned 0 hits). Isolated the actual cause via direct `curl` testing against the live endpoint: Open Library's `/search.json` applies an implicit AND across every word with no relevance fallback, so hit counts collapse almost geometrically as word count rises, regardless of whether the added words are abstract or concrete. **Decisive finding:** even queries that do return real hit counts aren't doing taste-aware matching — `cult novel` (238 hits) surfaced *1984*, *Interview with the Vampire*, and a *Batman* graphic novel in its first 15 results, exactly the kind of mainstream/famous picks this project exists to avoid. Conclusion: free-text search is structurally unfixable for this use case, not a phrasing problem — decided to deprioritize/drop it rather than keep tuning it.

**Also found and fixed:** several of tonight's draft log entries were dated a day ahead of the actual local date (2026-08-05 instead of 2026-08-04). Root cause: the container's system clock runs in plain UTC with no `TZ` set (`/etc/timezone` = `Etc/UTC`), while the actual working timezone is US Eastern (UTC-4) — confirmed by cross-referencing git commit timestamps against previously-correct doc entries. Since these sessions regularly run past UTC midnight (still evening in Eastern time), the harness's injected current-date value rolls over roughly 4 hours before the local calendar day actually does. This had already caused one undetected mislabel in committed history — last session's `docs/quality/eval-log.md` entry was headed 2026-08-04 but should have been 2026-08-03 (commit `49b4e09` landed at 02:03 UTC, i.e. 22:03 Eastern the day before) — corrected the doc text as part of tonight's commit rather than left wrong; the original commit itself wasn't rewritten, since amending git history for a one-day label typo isn't worth the risk. **Flag for future sessions:** don't trust the injected current-date value at face value for anything written in the UTC evening/night window — confirm the local date explicitly when a session's work spans that boundary.

**Next:** Investigate the subject endpoint specifically — whether `/subjects/{slug}.json` supports pagination (an `offset` param, and how deep each subject's catalog goes) and whether having the model request more than one subject tag per call would address the clustering without needing free-text search to carry any relevance burden, since taste inputs often don't map cleanly to a single tag. Temporary diagnostic logging (`lib/tools/searchBooks.ts`) and both eval-run scripts (`scratchpad/run-eval-narrow.mjs`, `scratchpad/attribute-pool-sources.mjs`) remain in place for that follow-up.

---

## August 5, 2026 — Google Books ruled out; Hardcover's tag-based search shows a different pattern

**Status:** Continuing the narrow-pool investigation from August 4. Google Books was tested as an alternative free-text source and ruled out — same structural defect as Open Library. Hardcover was tested as a fundamentally different retrieval mechanism (tag/community metadata rather than free-text) and shows a meaningfully different pattern on a single small test, but nothing proven at eval scale yet.

**Context:** The August 4 session found Open Library's `/search.json` structurally unfixable for taste-aware retrieval — implicit AND-matching collapses hit counts on multi-concept queries, and even queries with healthy hit counts (e.g. "cult novel," 238 hits) aren't taste-aware, surfacing mainstream/famous titles instead. Section 5's grounding architecture (`search_books`, wired live since August 1) was built assuming free-text search was a viable retrieval leg alongside the subject endpoint. Tonight tested whether that leg could be salvaged — first by swapping providers (Google Books), then by testing a source with a different retrieval mechanism entirely (Hardcover's tag/community metadata).

**Google Books investigation:** Three queries run against Google Books' `/volumes` endpoint.

1. `literary fiction granular sense of place moral ambiguity` (the same dense/abstract phrasing style that broke Open Library) — `totalItems: 4`. None were a plausible taste-match: a self-published "psychological fiction" title, two early-1900s novels ("Lying Prophets," "Red Harvest"), and an unrelated contemporary novel ("The Reluctant Human"). Sparse-result behavior similar in shape to Open Library's AND-matching collapse.
2. `cult novel` — 20 of 20 requested results returned. Genuine cult-fiction titles at the top ("Cult," "Classic Cult Fiction," "Cult Fiction," "The Cthulhu Cult") diluted by unrelated keyword matches and trailing off into book-industry trade periodicals by the end of the page ("The Book News Monthly," "Bookseller & Stationer and Office Equipment Journal"). Failure mode: literal keyword matching on "cult" and "novel" independently, not a concept of the genre.
3. `obscure literary fiction underrated` — `totalItems: 300` after a transient 503 on the first attempt. Of the 20 returned, none were actual obscure literary novels — almost entirely encyclopedias, literary-criticism reference works, and periodicals ("Literary Digest," "Academy and Literature," "Saturday Review of Politics, Literature, Science and Art," "Chambers's encyclopædia"). "Literary" is matching against reference-work titles/subjects, not fiction.

Ran the identical `cult novel` query against Open Library side by side for direct comparison: *Nineteen Eighty-Four*, *Interview With the Vampire*, and a *Batman* title all reappeared — the same three examples named in the August 4 entry, confirming that finding was repeatable, not a one-off.

**Conclusion (Google Books):** Ruled out as a fix. Same underlying defect as Open Library — literal keyword/title matching, no taste-awareness — just a different noise texture (Google Books skews toward non-fiction reference material; Open Library skews toward mainstream fiction). Switching free-text providers doesn't address the actual gap.

**Hardcover API investigation:** Tested as a different kind of source, not another free-text engine — Hardcover exposes user-assigned tags and genres per book (e.g. "Character driven," "Unloveable Characters"), which raised the question of whether querying *by* taste-adjacent tags, rather than by free-text description, could avoid the same failure mode.

*Coverage check:* Queried Hardcover for the 5 titles this project's narrow-pool problem has repeatedly clustered on (*The Memory of Love*, *So Long, See You Tomorrow*, *Independent People*, *Convenience Store Woman*, *Piranesi*). All 5 found, via the `search` GraphQL query (the `books` table blocks `_ilike`/pattern filtering server-side). 4 of 5 had populated tags, all 5 had genres — texture-level metadata like "Character driven" and "Unloveable Characters" that neither Open Library nor Google Books expose at all.

*Search-behavior check:* The actual question — does querying by tag surface obscure, well-matched books, or default to mainstream titles like both free-text engines did tonight — was tested next. Checked whether a "moral ambiguity"-adjacent tag exists before falling back to a proxy: pulled the top 500 tags by usage count (of 40,118 total) and searched for moral/ambiguity/complicit/antihero/gray-area terms — none matched (not an exhaustive check of all 40,118, only the popular end). Ran the test instead on two tags actually seen in the coverage check — `"Character driven"` AND `"Unloveable Characters"`, exact-match via the `taggings` relation, no ordering applied, limit 20.

**Result:** `users_count` across the 20 returned books ranged from 1 (*Los locos mueren de viejos*) to 2011 (*Prince Caspian*), with well-known authors (Twain, C.S. Lewis, Graham Greene) sitting alongside single-reader titles in the same unordered pull — no clustering around famous titles. That's a meaningfully different pattern from both free-text engines tested tonight, though tag-match *quality* (vs. just popularity spread — Twain's *Eve's Diary* under "Unloveable Characters" looks like a stretch) wasn't evaluated.

**Known constraints on Hardcover, not glossed over:**
- Beta API, and tokens reset without notice, per Hardcover's own documentation.
- Tag filtering is exact-match only — `_ilike`/pattern matching is blocked server-side on this API key (confirmed directly: identical "not permitted on this server" error on both `books.title` and `tags.tag`).
- No dedicated mood/theme query beyond the `tags` field itself (confirmed via schema introspection of root query fields).
- 40,118 total tags, no substring search available — finding the right tag for a given taste input isn't something that can be done ad hoc per-request.

**Conclusion:** Open Library remains the volume/breadth layer — nothing tonight replaces it. Hardcover is a candidate *second signal* to layer on top (tag-based filtering or re-ranking, or a supplemental pool), not a replacement. This is unproven at scale: tonight's test was two hand-picked tags against a 20-book pull, not a run against real eval cases.

**Next:**
1. Decide the integration architecture — does Hardcover supplement the candidate pool, or act as a filter/re-ranker on Open Library's results?
2. Build a taste-vocabulary-to-Hardcover-tag mapping — exact-match-only search against 40,118 tags isn't usable ad hoc per request.
3. Re-run the specific eval cases that previously produced repeated titles (*Satantango*, *The Memory of Love*) through a combined pool and check directly whether the repeats resolve.
4. Confirm the existing shuffle/metadata-stripping bias mitigations get applied to the combined pool, not just Open Library's slice.

---

## August 6, 2026 — Hardcover free-text search ruled out; Tag category split into three data types via forced-choice-widget detection

**Status:** Continuing directly from the August 5 session's Hardcover investigation, which had confirmed tag-filtering showed a genuinely different obscurity pattern (no clustering around famous titles) and ruled out Google Books' free-text search. Tonight's goal was to design the actual Open Library + Hardcover merge architecture — but before that could happen, two open questions from the 5th needed closing: whether Hardcover's own free-text search (as opposed to tag-filtering) was any better than Open Library's, and whether the tag vocabulary itself was reliable enough to build a taste mapping on. Both turned out to need resolving before any merge design work could start, so that became tonight's actual scope.

**Hardcover free-text `search` endpoint test:** Ran the same three benchmark queries used against Open Library and Google Books two sessions ago, this time against Hardcover's own `search` GraphQL query (Typesense-backed, `query_type: "Book"`, `per_page: 20` — distinct from the `taggings`-based tag-filtering mechanism validated on the 5th). Script: `scratchpad/hardcover-search-test.mjs`; raw output: `scratchpad/hardcover-search-raw-output.txt`.

1. `"literary fiction granular sense of place moral ambiguity"` — `found: 75`. Top hits were nonfiction/criticism whose titles happen to contain "literary"/"fiction" (e.g. "The Substance of Fiction: Literary Objects in China," "Stranger Than Fiction: The Art of Literary Journalism"). `text_match_info` showed `num_tokens_dropped: 5, tokens_matched: 3` on nearly every hit — Typesense partial-matched on 3 of ~8 tokens, degrading to a keyword match on "literary"/"fiction" alone.
2. `"cult novel"` — `found: 7` (vs. Open Library's 238). A much smaller, curated-feeling index rather than a broad LIKE-style scan. Top hit ("The Cthulhu Cult") is a genuine but obscure match; Fahrenheit 451 (10,895 users) also appears as a literal-keyword false-positive on "cult."
3. `"obscure literary fiction underrated"` — `found: 138`. Dominated by titles containing the literal word "Obscure" (*Jude the Obscure*, *Thomas the Obscure*, several unrelated genre novels titled "Obscure X") — literal title-word matching, not concept matching.

**Conclusion:** Same underlying defect as Open Library and Google Books — literal keyword/title matching, not taste-awareness. The difference is in degradation behavior, not match quality: no 0-hit collapse on dense multi-concept queries (Typesense drops tokens and partial-matches instead, visible in `num_tokens_dropped`/`tokens_matched`), and relevance scoring is inspectable (`best_field_weight`, `typo_prefix_score`) where Open Library's endpoint gives no such visibility. But the graceful degradation still produces noise — matching on leftover literal tokens rather than failing closed. Tags/genres/moods were frequently empty even on this endpoint, and populated metadata correlated with `users_count` (popularity), not obscurity. **Hardcover's free-text search is ruled out on the same grounds as the other two sources.** Tag-filtering remains the only validated Hardcover mechanism — and confirms the August 5 finding was specific to that mechanism, not something free text could also deliver.

**Tag credibility investigation — the core work of tonight:** With free text ruled out everywhere, tag-filtering was the only path left, which raised the question the 5th had flagged but not answered: how much of the 40,171-tag vocabulary is actually trustworthy?

- Corrected a misstatement from the August 5 entry: the field is `count`, not "usage count" — confirmed via introspection on the `tags` GraphQL type. Pulled threshold data via paginated queries (the API silently caps any single response at 100 rows regardless of the requested `limit`, requiring `offset`-based pagination to get accurate totals): **1,290 tags above `count > 50`, 780 above `count > 100`, out of 40,171 total tags.** Raw data: `scratchpad/hardcover-tags-gt50.json`, `hardcover-tags-gt100.json`.
- The top of the `Tag` category by count turned out to be dominated by a 9-tag cluster: Loveable Characters, Unloveable Characters, Strong Character Development, Weak Character Development, Diverse Characters, Not Diverse Characters, Character driven, Plot driven, A mix driven.
- Tested this cluster by pulling a random 30-book sample (of 41,652 books carrying ≥1 cluster tag) and decomposing taggings **per user**, not just at the book level. Book-level aggregation alone would have wrongly cleared this cluster as organic — popular books accumulate contributions from dozens of disagreeing taggers, so the aggregate shows apparent co-occurrence between opposite tags (e.g. David Copperfield showing both "Loveable" and "Unloveable" characters). Per-user decomposition on six multi-tagger books (David Copperfield, The Nickel Boys, Stars and Smoke, Fortune Academy, Cursed Prince, When the Tides Held the Moon) showed every individual user picks at most one tag from each of four mutually exclusive groups — valence (Loveable/Unloveable), development (Strong/Weak), diversity (Diverse/Not Diverse), and drive (Character/Plot/A mix, three-way) — confirming a fixed 4-axis forced-choice review widget, not organic tagging. Sample data: `scratchpad/hardcover-cluster-sample.json`.
- Extended the same co-occurrence method to the broader top-100 non-cluster `Tag`-category entries (`scratchpad/hardcover-top-tag-category-noncluster.json`) and found a second, even more rigid cluster: **`fast-paced` / `medium-paced` / `slow-paced`**, with **literal zero co-occurrence** across an 801-book pool against expected overlaps of 2.8–5.9 under independence — a starker signal than the character-development cluster's book-level pattern, suggesting a single canonical/algorithmic pace value per book rather than even a disagreeing crowd vote. Also found `N/A driven` (count 1,023) belongs to the original character-development cluster as a 4th "drive" option, missed in the initial 9-tag identification — per-user data confirmed it's applied almost always solo, with one exception (a single user applying both "A mix driven" and "Character driven" to the same book, out of ~200+ per-user picks inspected).
- Confirmed as organic and safe to use: genre tags, mood tags, and romance-trope tags (`enemies to lovers`, `forced proximity`, `friends to lovers`, `slow burn`) — normal-to-high multi-select co-occurrence (ratios 1.9–6.9 against independence), consistent with real books legitimately carrying multiple compatible tags at once. Raw co-occurrence data: `scratchpad/hardcover-cooc-book-samples.json`, `hardcover-cooc-books-tagdata.json`.
- Surfaced a separate, unrelated data-quality issue while scanning the top-100 list: a meaningful share of high-count `Tag`-category entries are personal shelf-management artifacts, not taste/content tags at all — `Calibre Import` (3,164), `#digitally-own` (1,991), `Audible` (540), `audiobook` (570), `humblebundle` (385), `VPL` (348), `libby` (321), `from-audible` (311), `Kindle` (237), `ebook` (227), `obsidian-import` (219), `to-read` (219), `#ALL#` (192). A naive "top N tags by count" approach would have pulled these in alongside genuine taste signal.
- Also noted a recurring case/quote-variant duplicate issue across categories: `"Loveable Characters"` (with literal quote marks, count 52) as a separate tag from `Loveable Characters`; `Tense` (Tag category, count 610) as a separate tag from `tense` (Mood category, count 45,155). This is a general dedup problem, not a one-off fix.
- **Methodological note for future sessions:** book-level co-occurrence alone is an unreliable test for forced-choice widgets when many independent users tag the same book — it can show *positive* correlation for a genuinely exclusive-per-user axis, because disagreeing users' choices aggregate into apparent overlap. Always decompose per-user before concluding a tag cluster is organic; the pace_trio cluster only read as more exclusive than the confirmed character-development cluster because it happens to have fewer independent taggers per book, not because the underlying mechanism is more rigid.

**Conclusion:** Hardcover's Tag category contains three distinct data types requiring different handling: organic taste tags (genres, moods, romance-style tropes — safe to use as-is), disguised forced-choice rating widgets (the character-development cluster + `N/A driven`, and `pace_trio` — exclude from the taste-vocabulary mapping; could be revisited later as a separate structured feature, not a free-text-style tag), and shelf-management noise (exclude via keyword filtering). Free-text search is ruled out entirely across all three sources tested (Open Library, Google Books, Hardcover). Tag-filtering on a cleaned vocabulary remains the validated path forward for Hardcover's role in the merge.

**Next:**
1. Build the concrete exclusion list: the confirmed rating-widget tags (character-development cluster + `pace_trio`, ~13 tags total) plus a keyword-based filter for shelf-management noise.
2. Build a light case/quote-insensitive dedup pass for the tag vocabulary.
3. Build the taste-vocabulary-to-Hardcover-tag mapping using only the cleaned vocabulary (genres, moods, romance-style tropes), connecting it to the question architecture's facets (anchor/why/appetite).
4. Then move to the actual merge/integration logic with Open Library — parallel API calls, decide supplement-vs-filter architecture. This was deferred from tonight since it depends on having a working, clean tag vocabulary first.

---

## August 9, 2026 — Full Tag-category scan closed out; exclusion list confirmed exhaustive; exclusion module built

**Conclusion:** Extended the August 6 forced-choice scan to the full remaining Tag-category vocabulary (177 tags, all non-cluster tags at count>100). No new clusters found — the ~13-tag exclusion list from August 6 is confirmed exhaustive at this threshold. Built `lib/hardcover/tagExclusions.ts` to encode it. Also fixed a scratchpad-persistence gap from last session.

**Cluster scan:** Tested 5 additional same-axis candidate pairs (Male MC/Female MC, POV person, POV count, MF/m-m, author gender). Male MC/Female MC ruled out as organic — per-user data showed real multi-select on the same book. The two POV pairs are inconclusive: zero co-occurrence, but also zero overlapping cases to run per-user decomposition on, so they're flagged unproven rather than confirmed either way. MF/m-m and author gender turned out to fall inside the already-scanned top-100 tier, not new territory.

**Exclusion module:** `lib/hardcover/tagExclusions.ts` exports `RATING_WIDGET_TAGS` (the 13 confirmed tags, exact-match) and `SHELF_NOISE_PATTERNS` (pattern-based — named platforms plus structural patterns for likely variants), combined via `isExcludedTag()`. Verified against the full 190-tag list: 32 excluded, 158 kept, zero false positives on manual review. Testing surfaced one additional noise family the original pattern set missed — `Shelf: NN <name>` personal custom-shelf labels (plus a malformed bracketed duplicate of one) — added as `/^\[?"?shelf:/i`.

**Process fix:** August 6's scratchpad files (data + scripts) didn't survive between sessions — gitignored/untracked, lost on environment reset. Force-added this session's key evidence files (tag list, analysis output, deep-pull data) to prevent recurrence.

**Next:** Build the taste-vocabulary-to-Hardcover-tag mapping using the 158 cleaned tags, connecting it to the question architecture's facets (anchor/why/appetite). Unlike the last two sessions, this is a design/judgment task, not a data-verification task.

---

## August 13, 2026 — Facet-to-tag mapping drafted; real gaps confirmed; reviews explored as a partial fix; reframed toward overdue eval test

**Correction:** Last entry's "158 cleaned tags" was stale — logged before the `Shelf: NN` pattern was added in that same session. Re-running `isExcludedTag` against the current module gives **153 kept, 37 excluded**, of 190 total. 153 is the real number going forward.

**Conclusion:** Drafted a facet-to-tag mapping (anchor / why→writing,world,characters,ideas,feeling / appetite / mood / commitment / turn-off) against the 153 cleaned tags. Good coverage on ideas, feeling, and mood; partial on world/genre. Five real gaps, confirmed by manually eyeballing the full raw tag list (not just the categorized summary) at the user's request:

- **Writing/voice** — no prose-style or craft vocabulary exists in the tag set at all.
- **Characters** — the tags that would directly answer this (`Loveable/Unloveable Characters`, `Strong/Weak Character Development`, etc.) are exactly the ones excluded as forced-choice rating-widget artifacts on Aug 6/9. Two independently-correct decisions in real tension.
- **Appetite** — needs tag rarity/co-occurrence frequency, not facet-to-tag lookup — a different mechanism entirely.
- **Commitment** — the direct tags (`fast/medium/slow-paced`) are excluded rating-widget noise; page-count metadata is likely the better source.
- **Turn-off** — current candidates are romance-spice-specific, not general content warnings. Hardcover's actual `Content Warning` tag category is unpulled and is likely the right source.

**Reviews investigated as a fix for the writing/voice gap.** Reviews live on `user_books` (`review`, `review_markdown`, `review_length`, etc.), not a standalone `Review` type — confirmed via introspection. Pulled samples for 8 literary-prose titles (Lolita, Blood Meridian, Beloved, Mrs Dalloway, The Sound and the Fury, Gilead, Stoner, Housekeeping). Real craft language shows up — "stream of consciousness," "form is content," "fragmented and circular by design" — vocabulary the tags never surfaced. Not building on this now: sparse relative to plot-summary/rating text, multilingual noise in the longest reviews, requires an LLM extraction step per book rather than a lookup (different mechanism than tag-matching), and likely thin on exactly the obscure titles this project cares about most — same popularity-correlation pattern found with tags on Aug 5. Documenting as a deliberate v1 candidate. Also hit the same edition-fragmentation problem tag/co-occurrence data had: "Blood Meridian" splits across 4+ `book_id`s with wildly different review counts per edition (0 vs. 117) depending on exact title string.

**Reframe:** No eval-case testing has happened since Aug 5 — every session since Aug 6 has been coverage/data-quality analysis on Hardcover, not a test of whether a combined Open Library + Hardcover pool actually resolves the original problem (the Satantango/*Memory of Love* repeats). That test is step 3 from the Aug 5 plan and is still undone. It's the real priority, ahead of further vocabulary auditing.

**Next:**
1. Build a rough Open Library + Hardcover merge and run it directly against the eval cases that previously produced repeated titles (*Satantango*, *The Memory of Love*) — the real test of whether the architecture works, gaps included.
2. Resolve the four flagged gaps (writing/voice, appetite, commitment, turn-off) with the user before building the mapping into code — none should be resolved unilaterally.
3. If turn-off needs it, pull and vet Hardcover's `Content Warning` tag category (unpulled so far).

---

## August 15, 2026 — Full Hardcover schema introspection closes remaining unknowns; Open Library + Hardcover merge architecture scoped and empirically validated

**Conclusion:** Schema introspection ruled out the two things a recommender would most want from Hardcover (similarity/recommendation data, award/prize data) as absent entirely, and confirmed page count as a real, well-populated data source. Separately, scoped the three open architecture decisions for the Open Library + Hardcover merge — all tracing back to the Aug 4 root cause (structurally different taste inputs collapsing onto the same Open Library subject bucket) — and validated the riskiest one (does Hardcover actually add diversity, or just re-surface the same books) empirically rather than by reasoning alone.

**Schema introspection** (`Book`/`Series`/`Edition`/`Author`/`List` + close relations, full field menu, not a targeted test): confirmed absent at the schema level — no similarity/recommendation field anywhere (only `user_books.recommended_by/for`, free-text personal notes, not an algorithm), no award/prize type or field anywhere. New useful finds: `pages` is well-populated on both `books` and `editions` (100%/88% in sample) — a real data source for the commitment facet, resolving part of the Aug 13 gap. `book_characters` exists as a structured relationship separate from the excluded rating-widget tags, but unverified — the unfiltered sample skewed toward real people in memoirs, fiction-character coverage unconfirmed. User-curated lists (`lists`/`list_books`) exist and are structurally solid, but `list_books.reason` — the field that would carry curator voice — was 0/30 populated in sample; not usable as-is. Scripts: `scratchpad/hardcover-schema-scan.mjs`, `hardcover-schema-report.mjs`, `hardcover-coverage-check.mjs`; raw schema in `hardcover-full-schema.json`.

**Merge architecture — three decisions:**
1. **Dedup:** exact match on `normalize(title) + normalize(author_lastname)`, not fuzzy — avoids false-positive merges of genuinely different books with similar titles. Omnibus/compilation entries (e.g. "Novels (Emma / Mansfield Park / …)") are a separate filtering concern, not folded into dedup, since they don't collide on this key. Cross-source duplicates get merged (Open Library baseline + Hardcover tags attached), not discarded down to one source's record.
2. **Retrieval breadth — multi-subject (primary) + pagination (secondary), both:** confirmed via direct testing that pagination increases volume within a bucket but doesn't touch the root cause (offset 0/20/40 on `literary_fiction` returned zero overlapping titles, cleanly proving the param works, but every page is still "generic literary fiction"); multi-subject changes *which* bucket feeds the pool and meaningfully diversifies it (`literary_fiction` vs. `historical_fiction`: 1/20 overlap, +95% pool growth from merging). Multi-subject addresses the diagnosed cause; pagination is a cheap, already-proven volume assist layered on top, not a substitute.
3. **Supplement, not filter/re-rank:** filter/re-rank either inherits the Aug 4 root cause (bounded by whatever Open Library already retrieved — can't rerank into diversity that was never fetched) or conflicts outright with the already-resolved spec §5b rule to strip ranking metadata and shuffle before the model sees the pool. Hardcover's `users_count` is scoped narrowly to merge-time tiebreaking only (which source's fields become canonical on a confirmed duplicate) — deliberately not a pool-wide popularity-deprioritization signal, to avoid re-importing the same naive-proxy mistake already ruled out with awards.

**Supplement decision validated empirically**, not just reasoned through (`scratchpad/hardcover-ol-overlap-test.mjs`, real API calls against two real eval-case taste inputs — case 3 vague, case 8 texture-match): Hardcover's tag-matched pool genuinely diverges from Open Library's rather than re-surfacing it — 4/29 shared on the vague-input test, 2/58 on the texture-match test, +26 to +28 real new candidates each time. Two findings surfaced by running the test that weren't anticipated going in: Hardcover has zero tags at count>50 for "atmospheric," "moral ambiguity," "sense of place," or "quiet" (`scratchpad/hardcover-tag-discovery.mjs`) — some taste inputs will only ever get an approximated Hardcover mapping, not a direct one. And sorting the Hardcover query by `users_count desc` reproduced the same popularity-convergence problem the OL side has been fighting since July — two different tag sets still shared 6 identical mega-popular titles (*1984*, *The Hobbit*, *The Great Gatsby*, etc.), because heavily-tagged books surface under almost any broad tag pull regardless of theme. Flagged as a concrete build constraint for the real merge, not a wait-and-see item.

**Next:**
1. Build the merge (dedup + multi-subject + pagination + supplement, per the decisions above) and run it against the eval cases that previously produced repeated titles (*Satantango*, *The Memory of Love*) — the real test of whether the architecture works.
2. Decide the Hardcover query ordering/sampling strategy before wiring it in — `users_count desc` is now a known-bad default, not an open question.
3. Resolve the four flagged gaps (writing/voice, appetite, commitment, turn-off) with the user before building the taste-facet mapping into code — commitment is now partly addressed by confirmed `pages` coverage, the other three remain open.
4. If turn-off needs it, pull and vet Hardcover's `Content Warning` tag category (unpulled so far).

---

## August 16, 2026 — Hardcover ordering decision built and verified; OL+HC merge built but paused — discovered the Aug 15 multi-subject/pagination fix was never built

**Conclusion:** Turned tonight's earlier Hardcover ordering decision (tag-match relevance + shuffle, not `users_count desc`) into working code, then built the Open Library + Hardcover merge — but paused before running it for real, because building the merge surfaced that the Aug 15 architecture decision's primary fix for the repeated-titles problem (multi-subject + offset pagination on Open Library) was decided but never actually implemented. Session ended blocked on an unrelated network issue before that gap could be investigated.

**Hardcover pool prep, done and verified:** `lib/hardcover/preparePool.ts` (`prepareHardcoverPool(tagIds)`) retrieves via `taggable_counts`, ranks by tag-match relevance, truncates to `WORKING_POOL_SIZE=15`, shuffles, normalizes to `BookCandidate`-compatible shape, strips ranking metadata except `usersCount` (merge-tiebreak only). Verified clean against both eval inputs (0 dropped-for-no-author rows, pool size matches 15 exactly). A ranks-16-30 diagnostic confirmed the truncation depth is sound: no junk through rank 30, but relevance decays gently rather than cliffing — ranks 16-30 carry the same mainstream lean as the top 15, so raising `WORKING_POOL_SIZE` wouldn't improve anything.

**New open finding, distinct from the `users_count` bug already fixed:** tag-match relevance still correlates with mainstream-ness on broad mood tags (`dark`/`tense`/`mysterious`) — broad tags simply accumulate more raw applications on widely-read books, so relevance-ranking decouples from platform-wide popularity without fully escaping it. Not investigating further now — revisit once real merged/eval output shows whether this actually surfaces as a problem downstream, not before.

**Merge built, not yet run:** `lib/merge/mergeCandidatePools.ts` dedups on normalized title + author-lastname (exact match, per the Aug 15 decision), merges metadata across sources on a match rather than discarding either record, and produces per-call source-tracking stats (raw pool size per source, duplicates removed, merged total, per-source %). Reviewed at checkpoint. Blocked from running against real data by the finding below.

**Discovered mid-build:** `searchBooks.ts` still only does single free-text + single-subject Open Library retrieval — the Aug 15 decision to add multi-subject queries + offset pagination (the *primary* fix for the narrow-pool/repeated-titles problem) was decided but never built. Paused the merge rather than run it against a known-insufficient OL pool. Following the same investigate-then-build pattern as tonight's Hardcover ordering work: test pagination and multi-subject in isolation, keep it simple, stop at one lever if it proves sufficient.

**Investigation started, blocked:** wrote `scratchpad/openlibrary-pagination-vs-multisubject-test.mjs`, targeting the real documented convergence pair — case-3 and case-8, both independently landing on `subject=literary_fiction` per the 2026-08-04 eval-log entry (the pairing that produced the shared *The Memory of Love* result). Never ran: `openlibrary.org` was unreachable for the rest of the session — TCP connect to port 443 timed out consistently, while DNS resolved fine and other hosts (`api.hardcover.app`, etc.) connected normally from the same environment. Checked independently via browser too; no public outage confirmed via third-party status checkers. Likely transient, not a Codespace-side network problem, but unconfirmed.

**Next:**
1. Retry `openlibrary.org` reachability.
2. If reachable: run the pagination-vs-multi-subject isolation test (script already written; steps 1/3/4 not yet run).
3. Decide which lever(s) to build into `searchBooks.ts` from the results — keep it simple, don't combine both unless the isolated tests actually show it's needed.
4. Verify the upgrade with a diagnostic, same pattern as tonight's Hardcover ranks-16-30 check.
5. Only then run `mergeCandidatePools.ts` for real against the eval cases, including the ones that previously produced repeated titles (*Satantango*, *The Memory of Love*).
6. Open, untested hypothesis to check once the merge runs: roughly 75-80% of the merged pool from Open Library, ~20-25% from Hardcover. Source-tracking stats are already built to measure this directly.
7. Carry forward from Aug 15: resolve the four flagged taste-facet gaps (writing/voice, appetite, commitment, turn-off) with the user before building the mapping into code.
8. Carry forward from Aug 13: pull and vet Hardcover's `Content Warning` tag category if needed for turn-off.

---

## August 19, 2026 — Pagination-vs-multi-subject test resolved; Hardcover locked in as fixed pre-fetch

**Conclusion:** Ran the pagination-vs-multi-subject isolation test blocked since Aug 16. Pagination works within a subject but doesn't touch cross-case convergence; multi-subject fan-out grows pool size but doesn't fix overlap either. Decided to build multi-subject fan-out anyway, for pool richness rather than as an overlap fix — cross-case OL overlap on structurally different inputs is expected when genuinely relevant, per eval rubric dimension 6. Separately, resolved a real architecture fork: Hardcover will be a fixed pre-fetch, not a model-invoked tool.

**Pagination vs. multi-subject test:** pagination works cleanly within a subject but doesn't fix cross-case convergence, since case-3 and case-8 already share a subject. Multi-subject fan-out grows each case's pool (+96%) but didn't fix cross-case overlap either — 56.6% overlap even after expansion. Flag: `translated_literature` subject returns 0 works at any offset — likely dead/misnamed on Open Library's side.

**Built:** final full-pool shuffle in `lib/merge/mergeCandidatePools.ts` (after dedup/combine) — fixes source-clustering (OL candidates were always listed before Hardcover-only ones). Multi-subject fan-out itself is still not built into `searchBooks.ts` — needed before further merge testing.

**Architecture decision:** Hardcover stays a fixed pre-fetch, not a model-invoked tool. `route.ts` will derive tags upfront, fetch Hardcover deterministically, call `mergeCandidatePools` once both pools exist. Intentionally asymmetric with Open Library's adaptive/model-invoked search.

**New gap:** no function exists yet to convert a taste description into Hardcover tag IDs. Needed regardless of the above, and needs to work in one shot since there's no adaptive correction under a fixed pre-fetch.

**Discussed, not tested:** widening Hardcover's tag list (currently ~2-3 tags) to increase retrieval reach — distinct from `WORKING_POOL_SIZE` (already tested, stays at 15). Widening tags doesn't increase Hardcover's share of the merged pool on its own; test in isolation next session, not bundled with a pool-size change.

---

## August 20, 2026 — OL fan-out, Hardcover tag-mapping, and the first real merge all built and run; route.ts still OL-only

**Conclusion:** Closed out the five carried-over build items from Aug 19 (OL fan-out, tag-mapping function, pool-size widen, real merge run, source-stat check), added a relevance floor to Hardcover's truncation after the pool-size widen surfaced a real quality problem, and ran the actual end-to-end `/api/recommend` route against case-3/case-8 to check the "Memory of Love" cross-case question directly rather than reasoning about it. **`route.ts` is not wired to the Hardcover pre-fetch/merge — tonight's end-to-end test was Open Library only.** That wiring is next session's first task.

**Built:**
- **OL multi-subject fan-out** (`lib/tools/searchBooks.ts`): `subject: string` → `subjects: string[]`, fetched in parallel and merged. Verified against case-3/case-8's real subject sets — pool growth matched the Aug 19 investigation's prediction almost exactly (+96%/+98%). `translated_literature`'s earlier flagged 0-works concern did not reproduce (94 works on spot-check) — not confirmed broken, but also not conclusively resolved either way.
- **Taste → Hardcover tag-mapping** (`lib/hardcover/mapTasteToTags.ts`, `lib/hardcover/tagVocabulary.ts`): one-shot LLM call over the 153-tag cleaned vocabulary (checked in as a snapshot, since it only lives in scratchpad otherwise). Count-bias is prevented structurally, not just by instruction — the model sees tag names only, shuffled, never counts. Tested against 4 structurally different eval cases: no full tag-set collapse, `Literature` recurred across 3/4 (a real vocabulary-gap symptom, not the selector defaulting to popularity). **Bug found and fixed during the Step 4 live run:** the model prefixed its JSON with stray reasoning text on case-8, breaking the parser — `parseSelectedTags` now extracts the first `[...]` span instead of assuming the whole response is valid JSON.
- **Relevance floor** (`lib/hardcover/preparePool.ts`): `WORKING_POOL_SIZE` 15→30 (ranks 16-30 confirmed junk-free per Aug 16 diagnostic), but the widen itself surfaced a new problem — ranks 16-30 on case-8's tags were dominated by a single loose tag match (`reflective`) pulling in genre-scrambled commercial thrillers. Investigated the relevance-score distribution across all 4 Step 2 tag sets before touching code: broad *mood* tags (`Emotional`, `reflective`) lose genre coherence entirely at relevance=1, while broad *category* tags (`nonfiction`) stay roughly on-genre even at relevance=1, just looser. Added `RELEVANCE_FLOOR = 2` — filter-then-slice, so the pool stops early rather than padding with subthreshold candidates once a tag set runs out of matches above the floor.
- **First real `mergeCandidatePools.ts` run** (previously built Aug 16, never run against real data): case-3 → OL 196 / HC 30 / 8 dupes / merged 218 (OL 86.7%, HC 13.8%); case-8 → OL 197 / HC 16 / 5 dupes / merged 208 (OL 92.8%, HC 7.7%). Both below the 75-80/20-25 estimate — **user confirmed that split was an estimate going in, not a target, and is comfortable with Hardcover landing lower as long as what it contributes stays relevant.** Read: the shortfall is mostly structural (OL's ~200-candidate fan-out vs. Hardcover's 30-candidate cap puts a ~13% ceiling on HC% before the floor does anything), not a floor malfunction — case-3 hit the 30-cap fully (floor cost it nothing this run), case-8 landed under cap at 16 (floor genuinely trimmed a thin set). Not treating the percentage as something to fix by loosening the floor or widening tags.
- **End-to-end test, OL-only:** ran the real `/api/recommend` route for case-3 and case-8. *The Memory of Love* — the original Aug 4 convergence title, which had resurfaced in both cases' raw merged candidate *pools* — did not appear in either case's actual output, and the two cases shared zero final picks. Resolves clean per rubric dimension 6: pool-level co-occurrence didn't translate into output-level convergence.

**New open item:** case-8's output tonight (*Sátántangó*, *The Garden of Evening Mists*, *The Informers*) shares 2 of 3 titles with the Aug 3 2026 log's case-8 run (*Sátántangó*, *Paris Trout*, *The Garden of Evening Mists*) — same-case, cross-*session* repetition, not cross-case convergence. One data point; could be a genuinely stable best-answer set for a narrow brief, or an early staleness signal. Unresolved, flagged not judged.

**Carried over, still open:**
1. Hardcover tag-list widening (currently 2-4 tags via the mapping function) as a separate lever from pool size — discussed Aug 19, still not tested in isolation.
2. `rankByTagRelevance`'s "dropped N row(s) with no author" behavior — fired for real tonight (9 rows on case-3, 2 on case-8) but wasn't investigated; unclear whether it's dropping real taggable candidates.
3. `translated_literature`'s 0-works flag — not reproduced tonight, not conclusively cleared either.
4. `Need to Tag` (id 34115) sitting in the 153-tag cleaned vocabulary — reads like a Hardcover platform placeholder, not a taste tag. Never selected in testing so far, but not excluded either; flagged for a decision, not acted on unilaterally.

**Next:**
1. Wire Hardcover's pre-fetch + `mergeCandidatePools` into `route.ts` for real (currently OL-only) and rerun the end-to-end test against case-3/case-8 — tonight's end-to-end result doesn't yet reflect the full architecture this session just built and verified in isolation.

**Next:**
1. Build multi-subject fan-out into `searchBooks.ts`.
2. Build the taste-to-Hardcover-tag mapping function.
3. Wire Hardcover into `route.ts` as fixed pre-fetch; call the merge there.
4. Test widening Hardcover's tag list in isolation.
5. Run the real merge for case-3/case-8; check the merged pool and source-tracking stats.
6. Carry forward from Aug 15: resolve the four flagged taste-facet gaps with the user before building the mapping into code.
7. Carry forward from Aug 13: pull and vet Hardcover's `Content Warning` tag category if needed for turn-off.

---

## August 27, 2026 — Hardcover wired into route.ts for real; first live OL+HC merge test; two new bugs found

**Conclusion:** Wired Hardcover as a parallel pre-fetch in `route.ts` — concurrent with the OL adaptive tool loop, merged via `mergeCandidatePools` inside the tool-result handler on each `search_books` call rather than once up front, per the Aug 19 decision. Added backend-only failure tracking, rotated the Hardcover token, then ran the first live end-to-end test of the full pipeline — surfaced two new bugs in the process.

**Built:**
- **Hardcover wiring** (`route.ts`): pre-fetch starts concurrently with the OL loop; merge happens per `search_books` resolution, not as a single upfront pool combine, since no OL pool value exists outside an individual tool call.
- **Hardcover failure tracking** (`scratchpad/hardcover-failure-log.json`): NDJSON-append, same convention as `query-log.json`. Four categories — `missing_token`, `hardcover_api_error`, `empty_tag_mapping`, `tag_mapping_error`. Never surfaced to the client; any Hardcover failure silently degrades to OL-only.

**Token rotated:** old `HARDCOVER_API_TOKEN` was invalid/expired (confirmed via a standalone 401 diagnostic). New token scoped narrowly to `read:catalog:data` + `read:catalog:search`.

**First live end-to-end test (case-3, case-8):** case-3 — genuine working OL+Hardcover merge, ~87/13% split; all 3 final picks traced back to OL's own pool (Hardcover candidates present but passed over, not absent). case-8 — hit a second, distinct Hardcover bug: `parseSelectedTags` threw a `SyntaxError` parsing `mapTasteToHardcoverTags`'s output for this input; caught correctly, logged as `tag_mapping_error`, degraded to OL-only.

**New bugs, not fixed tonight:**
1. `hcGraphql()` doesn't detect non-GraphQL-shaped error responses (surfaced by the invalid-token diagnostic — a 401 with no `data`/`errors` field crashed downstream instead of failing cleanly).
2. `parseSelectedTags`'s bracket-extraction JSON parsing isn't robust to all model output shapes (surfaced by case-8).

**Next:**
1. Fix `hcGraphql()`'s error-shape handling.
2. Fix `parseSelectedTags`'s parsing robustness.
3. Re-run case-3/case-8 (and ideally more cases) once both are fixed, for a second clean read on the OL/HC split and whether Hardcover ever makes the final 3.

---

## September 2, 2026 — Both open Hardcover bugs fixed and merged; case-8 verified clean

**Conclusion:** Fixed both bugs carried from Aug 27: `hcGraphql()`'s non-GraphQL error detection (PR #1) and `parseSelectedTags()`'s fragile JSON extraction (PR #3). Merged all three open PRs to `main` in dependency order — #1, then #3, then #2 (Hardcover route wiring) — so the live route never ran with the buggy tag parser. Re-ran case-8 against current `main`: `mapTasteToHardcoverTags` succeeded, and Hardcover candidates genuinely reached the merged pool.

**Built:**
- **`hcGraphql()` hardening** (`lib/hardcover/preparePool.ts`): checks `res.ok`/status before assuming a valid GraphQL body, wraps `res.json()` in try/catch for non-JSON responses, and checks both the standard `errors` array and top-level `error`/`message` fields.
- **`parseSelectedTags()` fix** (`lib/hardcover/mapTasteToTags.ts`): replaced the greedy `/\[[\s\S]*\]/` regex with `extractJsonArraySpan()` — scans forward from each `[`, tracks bracket depth to find its balanced `]`, and requires the candidate span to actually `JSON.parse` as an array before accepting it, retrying from the next `[` on failure. Needed because a balanced pair isn't necessarily the *right* one — stray bracket text before the real array (e.g. "themes like [betrayal, memory]") is itself self-contained and balanced.

**Merge:** #1 → #3 → #2, all clean/mergeable, no conflicts. `tsc --noEmit` re-run after each merge — only pre-existing scratchpad-only errors (confirmed identical on pre-PR `main`), nothing new. Merged branches deleted, local and origin.

**Case-8 verification** (`scratchpad/step4-real-merge.mts`, against current `main`): tags selected `["mysterious","Tense","dark","reflective"]`, Hardcover raw pool 16, merged pool 211 (92.9% OL / 7.6% HC) — 15 `[hardcover]`-only entries plus 1 deduped cross-source entry (*The Bell Jar*). No fallback to OL-only; Hardcover's presence in the pool is real, not nominal.

**Also reran case-3** (same script): also clean. Tags `["General","fiction","Novel","read"]`, Hardcover raw pool 30, merged 218 (86.7% OL / 13.8% HC), 1 cross-source entry (*1984*) survived dedup. (Recovered from an uncommitted draft on Sept 28.)

**Open, not yet done:** this only confirms Hardcover candidates reach the merged *pool*, not that any survive to the model's final 3 picks. No end-to-end run through the live `/api/recommend` route was attempted for case-8 this session.

**Next:**
1. Run case-8 end-to-end through the live route; check whether any Hardcover-sourced candidate makes the final 3.
2. Extend beyond case-3/case-8 now that both bugs are fixed.

---

## September 17, 2026 — Hardcover reachability confirmed proportional not structural; tag-widening closed as non-viable; slow-burn tag collision found

**Conclusion:** Diagnostic-only session (merge-cap check, ground-truth + inflated-share stress test, empty-API-response repro check, tag-widening blind test, slow-burn root-cause check) — no production code changed. Hardcover's low final-pick rate is proportional rarity, not a structural cap or bias; the empty-response bug seen in a throwaway stress-test script didn't reproduce through the real route; tag-widening doesn't improve pick quality; a real tag-vocabulary bug was found causing "slow burn" (a romance-trope tag) to collide with "slow, immersive" taste language.

**Findings:**
- **Reachability confirmed, no fix needed:** `mergeCandidatePools.ts` has no cap after combine (read-only verified, no slice/truncate). Organic runs (cases 1/3/6/9/10) produced zero Hardcover final picks; an inflated-share stress test (~45% HC) got Hardcover picks selected (2/3 in case-3) — rarity is proportional to Hardcover's small merged-pool share, not a structural block.
- **Empty-API-response bug: not reproducible via production path.** Throwaway `scratchpad/hc-stress-test.mjs` hit it deterministically (3/3 attempts, same 3 cases); the identical 3 inputs passed cleanly (3/3) through the live `/api/recommend` route. Root cause still unknown — treated as a stress-test-script artifact, not a production risk. No action unless it recurs in production.
- **Aug 16 mainstream-correlation finding: still open, blocked on missing instrumentation.** `preparePool.ts` strips `tagRelevanceSum` before the pool leaves the module — no relevance-score data exists in any log to check the hypothesis against. Not pursued further this session.
- **Tag-widening tested and closed — not a viable lever.** Blind-judged fit rate (case-1, real Hardcover data): baseline 6.3% Fits / 31.3% Fits+Unsure (n=16 scored) vs. widened 7.1% Fits / 21.4% Fits+Unsure (n=14 scored) — statistically the same. Widening adds raw volume, not quality.
- **New bug found: "slow burn" tag collision, root cause confirmed.** It's a romance-trope tag (Aug 6 audit — same cluster as "enemies to lovers"/"forced proximity"), not a pacing tag (a separate fast/medium/slow-paced cluster exists and excludes it). `mapTasteToTags.ts`'s `buildPrompt()` shows the model only bare tag strings with no category context, so case-1's "slow, immersive" phrasing can literally string-match "slow burn" — likely a real contributor to both groups' low fit rates above.

**Next:**
1. Scope and build a fix for the slow-burn/tag-category-collision bug — likely tag-category context in the mapping prompt, or excluding known romance-trope tags from general taste-matching.
2. If the Aug 16 mainstream-correlation question still matters, add relevance-score logging before re-testing it — current instrumentation can't answer it.
3. No action needed on merge-cap, empty-response bug, or tag-widening — closed for now per this session.

---

## September 18, 2026 — Slow-burn tag collision closed as accepted limitation; v0 wrap-up plan set

**Conclusion:** Sept 17's "slow burn" tag-collision finding was investigated further and deliberately closed, not fixed — two fix approaches considered and rejected. Engine is now considered functionally complete for v0; a prioritized wrap-up plan is set below before moving to the next phase.

**Slow-burn tag fix — investigated, deferred:** No category/cluster metadata exists anywhere for Hardcover's 153 tags — `tag_category_id` is uniform across all 190 raw pulled tags, giving zero discriminating signal (e.g. between romance-trope and pacing tags). Two fixes considered and rejected: (1) a manual category-labeling pass, rejected as disproportionate complexity/judgment-calls for one confirmed instance; (2) attaching 2-3 sample titles per tag so the model infers meaning from real examples, rejected on bias-risk grounds — sample titles would skew toward the most popular/heavily-tagged books, reimporting the mainstream-correlation problem flagged Aug 16. **Decision:** leave as a documented, accepted limitation — only one real collision confirmed (case-1), found only because it was specifically tested for, not evidence of a broad active problem. Revisit only if it demonstrably affects recommendation quality in a future eval run.

**Next (v0 wrap-up, priority order):**
1. Low-hanging fruit: surface OL/HC source-tracking in dev/debug output; run one full 10-case eval as a dated "v0 baseline" score; document known limitations (tag-collision above, Aug 16 correlation question, cases 3/7a/7b being UI-dependent) as part of shipping v0.
2. Repo cleanup, before other work — goal is navigability for a resume/portfolio reviewer, not just function. Likely targets: `scratchpad/` (already flagged disorganized), pruning diagnostic JSON logs, confirming `docs/` reads cleanly top-to-bottom.
3. Build a decision log separate from this file — short, narrative-style record of key product decisions and notable rejected paths (e.g. tag-example enrichment, tag-widening), meant to be speakable in an interview/portfolio context.
4. Define next-steps/categories for post-engine work — most likely the question-flow UI (adaptive trio, phrasing pools, rejection path) as the next major phase, plus where remaining engine polish/known limitations fit relative to it.

---

## September 20, 2026 — Ungrounded picks found; fallback removed and code-enforced; eval re-run clean on grounding, validator bug found and fixed

**Conclusion:** The model was recommending from its own knowledge despite a grounded candidate pool. Fixed by removing the Spec 5b trained-knowledge fallback and enforcing "all 3 picks from the pool" in code, not just in the prompt. A full eval-set re-run found zero truly ungrounded picks but exposed a bug in the new validator (false rejections), now fixed. **PR #5 is ready for review and not merged — the merge decision is still open.** (Also shipped earlier today: OL/HC source-tracking in dev logs, PR #4, merged — the first part of the Sept 18 wrap-up item 1.)

**Finding:** 2 of 3 picks in a test request (*So Long, See You Tomorrow*, *A Month in the Country*) were absent from every retrieved pool — confirmed by fuzzy-searching the logged OL pools and checking Hardcover's spelling and replaying its pipeline, not assumed. The prompt only said to ground picks "rather than relying *solely* on trained knowledge," and Spec 5b explicitly allowed a fallback — the constraint had only ever been implicit.

**Fix (PR #5):**
- Prompt + tool description: fallback removed; `search_books` required; all 3 picks MUST come from the retrieved pools, even a small one.
- `lib/merge/pickGrounding.ts` + `route.ts`: picks are checked against the pools the model was shown; a miss (or unparseable answer) retries the whole generation, max 3 attempts, then a clean 502 with no picks.
- No thin-pool recovery path built, by design — a too-small pool now ends in that 502.

**Full eval re-run (11 cases):** 14 attempts, 42 picks, **zero truly ungrounded**; 10/11 cases delivered; the 30 returned picks were 27 OL / 3 HC. Per-case table and rubric scores in `docs/quality/eval-log.md`.

**Validator bug, found by that run and fixed (`ac51f69`):** the check reused the merge's `dedupKey` and falsely rejected all 5 picks it rejected — every one was legitimately in the pool. Example: *Sátántangó* — Open Library stores accents decomposed, the model writes them precomposed, so identical-looking titles keyed apart (also: dropped subtitles, and an empty author key that matched as a wildcard). It caused case 3's 502 and a wasted retry in case 4. Fix: a tolerant key inside `pickGrounding.ts` only (merge untouched). Verified by 22 unit checks on the real failing strings plus a live re-run of cases 3/4/1/8 — all HTTP 200 on attempt 1, all OL-sourced (the first attempt at that re-run was invalid: Open Library was down, every pool empty; re-run after it recovered). **The full 11-case set has not been re-run since the fix.**

**Separately flagged, pre-existing (not caused by this work):** case 10 returns the same two staple titles (*We Have Always Lived in the Castle*, *The Little Stranger*) it has across Prompt v3, the Aug 1 run, v4, and today — the cross-session variety issue already noted in `docs/quality/eval-log.md`, still open.

**Status:** PR #5 open and mergeable, ready for review. **Not merged; the merge decision is unresolved.**

**Update:** PR #5 was merged into `main` as `9136198` later the same day (2026-09-20).

**Next:**
1. Decide whether to merge PR #5.
2. After merge, run one clean full 11-case eval — today's full run predates the validator fix — and record it as the dated v0 baseline (Sept 18 wrap-up item 1).
3. Investigate the thin/empty-pool case on its own — it now fails closed (502), e.g. during an Open Library outage, where it used to return ungrounded picks.
4. Watch for remaining false-rejection risk in the author key ("Last, First" pool entries, transliterated names); not observed so far.
5. Case 10's repeated staple titles remain an open item.

---

## September 23, 2026 — v0 baseline run + rubric scoring; one pre-launch data-integrity bug found

**Status:** Engine considered functionally done for v0, with documented limitations. Full baseline eval run and rubric scoring complete post grounding fix (PR #5).

**What happened:** Ran the 11-case eval against live `/api/recommend` on `main` (9136198) via `scratchpad/run-eval-grounded.mjs`, then scored all 11 against the 6-dimension rubric. Grounding fix confirmed clean: 11/11 HTTP 200 on attempt 1, zero validator rejections. Found one real bug: case 8 described Izzo's *Garlic, Mint & Sweet Basil* (an essay collection) as a noir novel — that plot belongs to his Marseille Trilogy; the grounding validator only checks that a title exists in the pool, not that the description matches the book. Also flagged: cross-case title repeats, weak non-obviousness on 3 cases, zero Hardcover candidates on case 4 (cause unchecked), and raw OL metadata leaking into display strings. Full findings and scores: `docs/quality/eval-log.md`, "2026-09-23 — v0 baseline scoring (post grounding fix, PR #5)".

**Next session (in order):**
1. Read-only check: which fields each candidate carries when the model sees it in the search_books tool result (show one real example), and why case 4 got 0 Hardcover candidates (check `scratchpad/hardcover-failure-log.json`).
2. Decide how to address the wrong-book description (fix now vs. pre-launch).
3. Repo cleanup.
4. Decision log.
5. Post-engine planning (likely question-flow UI).

---

## September 26, 2026 — Wrong-book description fix shipped (PR #6), gated on hard evidence

**Conclusion:** The Sept 23 pre-launch blocker is fixed for its class of error. Final picks are now looked up by catalog ID, and a pick whose catalog subjects mark it as criticism of its genre gets its description checked and rewritten by Haiku; all other picks pass through unchanged. PR #6 merged into `main` as `913e694`. Full write-up: `docs/quality/eval-log.md`, 2026-09-26; spec: Section 5e.

**Findings:**
- Root cause confirmed: the model sees only title/author/subjects/sources per candidate and describes picks from memory.
- Case 4's 0 Hardcover candidates (Sept 23 item 1): `empty_tag_mapping` on every case-4 run — its input names no genre, mood, or theme to map to a tag.
- Replays on a fixed 7-pick set looked strong, but fresh live picks exposed false positives (an accurate *Los informantes* blurb made wrong), so the check was gated on hard evidence instead of more prompt rounds. Sonnet 5 tested and rejected (slower, not more accurate).

**Result:** 45/45 on target across 15 frozen picks × 3 runs. Added latency: lookups only (0.4–5.0s) for most requests; +2.6–3.2s when a pick has the hint.

**Also:**
- Git author name switched to `grdengnome` (global config). Rewriting the 44 commits under the old username is deferred to repo cleanup.
- **Open question:** the model can still see each candidate's `sources` field, though Spec 5b says ranking/origin metadata is stripped (`toModelPool` keeps `sources` by design of the merge). Possibly related to how rarely Hardcover candidates become final picks — unverified.

**Next session (in order):**
1. Repo cleanup, including `scratchpad/` and the old-username history decision.
2. Decision log.
3. Post-engine planning (likely the question-flow UI).

---

## September 28, 2026 — Repo cleanup, history rewrite, build fix, decision log

**Conclusion:** Repo cleanup done, and it surfaced two real issues: personal data still in git history, and an app that couldn't build from a fresh copy. Both fixed. Wrote the decision log (`docs/decisions.md`) and refreshed README and CLAUDE.md to match the v0 engine.

**History rewrite:** Removed the old username (44 commits) and a personal email from all history via `git filter-repo`, one rewrite covering both, then force-pushed. Verified from a fresh clone: 0 matches for either, all 57 commits under grdengnome with the noreply address. Updated 11 commit-ID references in the docs. GitHub keeps pre-rewrite copies of PRs #1–6 that a push can't reach, so a GitHub Support ticket was filed to purge them (0 forks confirmed).

**Scratchpad:** Removed 21 finished experiments (recoverable from history), committed 13 untracked September scripts after a secrets scan, and added `scratchpad/README.md` indexing the rest as critical / tools / evidence. Recovered the Sept 2 case-3 rerun from an uncommitted draft into that entry.

**Build fix:** `next build` failed on a clean checkout because `tsconfig.json` type-checked scratchpad scripts; it only passed locally because of untracked files. Excluded `scratchpad/` from the type check; a clean-checkout build now passes.

**Docs:** `docs/decisions.md` records 69 decisions and rejected paths across 12 sections, with CLAUDE.md rules for keeping it current. README rewritten around the v0 engine (how it works, status, setup). CLAUDE.md updated with current priority, engine map, enforced rules, the secrets rule, and new "looks like a bug but isn't" entries. eval-set status line corrected.

**Next:**
1. Refresh spec.md alongside planning: Hardcover architecture is missing, §4b still says grounding is unresolved, and §5b overstates free-text search.
2. Post-engine planning: confirm the next phase (likely question-flow UI), sort `decisions.md` §12 open questions into before / alongside / later, and pick a first build step.
3. Watch for the GitHub Support reply on the PR-ref purge.

---

## September 29, 2026 — Sources hidden from the model; full v0 product planned; spec refreshed

**Conclusion:** Closed the `sources` open question (PR #7) and planned the complete v0 product end to end. v0 is now a deployed product (question flow, cards, feedback, rejection path), not just the engine. The spec is rewritten around it, with a 7-phase build plan starting with the foundation.

**Sources field (PR #7, merged):** The model could see which catalog each candidate came from, against the spec's own rule. Removed it from the model's view (it's kept internally for grounding, logging, and tracing). Cases 1/5/8/9: all 200 on the first attempt, no grounding failures, 1/12 picks from Hardcover, in line with its pool share. Subject formats still differ by catalog; not normalized, since the Sept 17 stress test showed no evidence of bias.

**v0 planning:** Considered a text-box-only thin slice first; chose to plan the whole flow screen by screen, because the pieces depend on each other. Key decisions (full list in `docs/decisions.md` §1.7–1.10, §2.10–2.17, §9.7–9.9):
- Anchor autocomplete that never blocks; an AI taste summary as the engine input, code-checked with a template fallback; read-back only on the rejection path.
- Cards without ratings; a configurable "find this book" link (Bookshop.org affiliate → Open Library); 2–3 reserve picks per run so swaps are instant; 👎 records feedback and offers an optional swap; the rejection path is capped at three reruns.
- Loading shows reflected-back answers, then curated, verified author facts. Anonymous feedback events are the one exception to stateless.
- A visual design pass before building any screen; engine speed as its own workstream.

**Docs:** `spec.md` rewritten (Hardcover and the merge documented; stale grounding and free-text sections fixed; new v0 sections §4f–4k; build plan §8). 15 decisions added to `decisions.md`. CLAUDE.md points to Phase 1. Also restored upstream tracking on local `main`, lost in the Sept 28 history rewrite.

**Next:**
1. Phase 1, foundation: choose hosting and confirm its request-time limit (engine runs take up to ~2 minutes); move logs to a hosted data store; add a rate limit and monthly spend cap.
2. Phase 2: the visual design pass (question screens and cards together).
3. Watch for the GitHub Support reply on the PR-ref purge.

---

## September 30, 2026 — Hosted on Vercel, privately

**Conclusion:** The engine runs on Vercel's free (Hobby) plan, locked behind Vercel login, using a spend-capped API key. First live request: 200 in 19s. Stays private until the data store and rate limit exist.

**Hosting:** Chose Vercel Hobby (300s functions, built for Next.js, PR preview links, can't bill). Netlify ruled out (60s limit); Render/Railway cost money or sleep. Hobby is non-commercial; revisit if the affiliate link or a real launch needs Pro.

**Setup:** Console workspace `book-recommender-prod` with a $20/month cap and alert, its key only in Vercel. Deployment Protection on all deployments; both keys stored as Secrets. PR #8 set `maxDuration = 300`, tested on its preview before merging.

**Found:** The route returns `recommendations` as raw model text (JSON wrapped in code-fence markers), not structured data. Fix before cards (spec §4b).

**Next:**
1. Choose a data store; move file logs there; add a per-visitor rate limit.
2. Then open the site publicly and start Phase 2 (visual design pass).
3. Watch for the GitHub Support reply on the PR-ref purge.

---

## October 3, 2026 — Visual design pass begun; five themes approved

**Conclusion:** Reordered the plan: design now, data store and rate limit just before going public (nothing uses them while the site is private with no screens). The design brief is set, and five rotating themes are approved for the question and reveal screens. Written up in `docs/design/design-system.md`; decisions in `decisions.md` §13.

**Brief:** For readers first, aiming for a cult following. Feeling: Epic, Clean, Colorful. Working name: Worm. "Clean, never quiet": few words per screen, 7–8 out of 10 energy, with the reveal as the 10.

**Themes:** The app opens in a different genre theme each visit, on one shared layout: Bookshop, Fantasy, Superhero, Mystery, Sci-fi. Each theme changes fonts, shapes, fields, and wording, not just color. Random per visit; a user light/dark toggle is deferred. A small worm, costumed per theme, appears on every theme's question screen as a brand detail.

**Reveal flow:** One book per screen with the cover dominant, then all three together, then a detail page per book.

**Mockups:** Question and single-book reveal in all five themes; "all three" and detail in Bookshop only. Placeholder covers; no motion yet.

**Next:**
1. Design the remaining screens: follow-up questions, loading, rejection path, errors; then "all three" and detail in the other four themes.
2. Design motion: the reveal animation and button feedback.
3. Engine: return structured, card-ready picks (spec §4b).
4. Watch for the GitHub Support reply on the PR-ref purge.

---

## October 4, 2026 — Café Bookshop mocked for all eight screens

**Conclusion:** Café Bookshop replaced Bookshop and became the home theme (commit 7d15149). It is now mocked for all eight screens: question, follow-up, loading, reveal, all three, detail, rejection read-back, and error. The rules settled for those screens are in `docs/design/design-system.md` §3; decisions in `decisions.md` §13.13–13.17.

**Later idea logged:** shelf items that reflect the reader (needs the app to remember a visitor, so not v0).

**Open:** whether the loading progress bar reports real engine stages or loops; whether Café Bookshop stays in the random rotation.

**Next:**
1. Extend the other four themes to the same eight screens, one theme at a time, starting with Mystery.
2. Motion pass: the reveal, the answer-button press, staged fade-ins.
3. Engine: return structured picks.
4. Before going public: data store and rate limit.
5. Watch for the GitHub Support reply on the PR-ref purge.

---

## October 5, 2026 — Static design complete: all 40 screens mocked

**Conclusion:** All five themes are mocked for all eight screens (40 screens). The static design is done; motion is the remaining design step. Decisions in `decisions.md` §13.18–13.19.

**New rule:** each screen shows a different corner of its theme's world (Mystery: street, desk, office window, dead-end alley), tied together by palette, light, fonts, and the worm (`design.md` §2).

**Changed:** question-screen counters ("Chapter the First", "ISSUE #1", etc.) removed in every theme, per the no-counter rule.

**Living design:** the design is not locked; screens will keep being refined and themes added. Mockup source files snapshotted to `docs/mockups/` so the artwork can be reused when screens are built.

**Motion (question screens):** settled in a tappable prototype (`docs/mockups/motion-question-press.html`): staged entrance, answer press, button hidden until there's something to submit, second tap unselects, page-turn exit, reduced motion respected. Later questions enter about 40% faster. Written up in `design.md` §7; decisions 2.18, 13.20–13.21.

**Fail path for typed answers:** never block; one gentle nudge for obviously unusable text, then move on (`spec.md` §4a, decision 2.19).

**Open:** whether the loading progress bar reports real engine stages or loops; whether Café Bookshop stays in the random rotation.

**Next:**
1. Motion for the reveal, then loading screens, then carry motion to the other four themes.
2. Owner sign-off on the full design.
3. Engine: return structured picks.
4. Before going public: data store and rate limit.
5. Watch for the GitHub Support reply on the PR-ref purge.

---

## October 6, 2026 — Café Bookshop motion complete: reveal and loading

**Conclusion:** Café Bookshop motion is complete end to end (questions, loading, reveal). Reveal and loading were each settled today in a prototype; written up in `design.md` §8–9, decisions 13.22–13.29.

**Reveal** (`docs/mockups/motion-reveal.html`): each pick arrives wrapped in kraft paper and twine; the user taps the book to unwrap it (no button). A ~3s suspense build shows three clue chips (year, page count, one-word mood), then one of three reveal styles plays (Pinball, Coin spin, Vanish and slam), never the same twice in a row. After landing, the cover can be tilted and brought forward for a closer look.

**Loading** (`docs/mockups/motion-loading.html`): a living scene, staged entrance, and three progress bars tied to real engine stages, then a hand-off into the first wrapped book.

**Engine impact:** card-ready output must supply the three clue values (`spec.md` §4b–4c), and the engine must report its stage changes (searching, choosing, double-checking) for the loading bars.

**Open:** wrappings and reveal-prompt wording for the other four themes (`decisions.md` §12).

**Next:**
1. Wrappings and motion for the other four themes.
2. Owner sign-off on the full design.
3. Engine: return structured picks, including the three clue values, and report stage changes.
4. Before going public: data store and rate limit.
5. Watch for the GitHub Support reply.

---

## October 7, 2026 — Reveal and loading motion complete for all five themes

**Conclusion:** Reveal and loading motion are done for all five themes, and every theme has its wrapping. Mystery also has its question-screen motion; the other three themes wait for a question-flow pass. Written up in `design.md` §6–10, decisions 13.30–13.34.

**Wrappings:** kraft paper (Café Bookshop), manila case envelope (Mystery), sealed leather book (Fantasy), foil trading pack (Superhero), cargo capsule (Sci-fi). Prototypes in `docs/mockups/motion-reveal-*.html` and `motion-loading-*.html`.

**New rules:** scene props fade once the cover lands; the author fact arrives last on the loading screen (about 8–10s); the worm keeps one mascot form in every theme; Fantasy's wrapping sticks to the theme's own colours.

**Closed:** GitHub Support completed the cleanup: the old pull-request references are gone and the old commit URLs return Not Found. This closes the item open since September 28.

**Open:** reveal-prompt wording per theme; how to keep the question flow fresh; how much book detail to show on the reveal versus the detail screen (`decisions.md` §12).

**Next:**
1. Question-flow pass in Café Bookshop first (formats, wording variety, scenes), then roll out to all themes with motion.
2. Owner sign-off on the full design.
3. Engine: structured picks with the three clue values, and stage reporting.
4. Before going public: data store and rate limit.

---

## October 8, 2026 — Question-flow pass, part 1: answer formats

**Conclusion:** Started the question-flow pass. v0 questions now use five answer formats (pick one, open text, this or that, pick a few, scale), prototyped and iterated for Café Bookshop in `docs/mockups/motion-question-formats.html`. Written up in `design.md` §8, `spec.md` §4a and `question-bank.md`; decisions 13.35–13.39.

**Prototype:** this-or-that cards with gently animated art; sugar-packet mood tags with "More moods"; a heaviness scale with a book-shelf visual; a hold-to-pour length question with four bands; haptics on the scale and pour where supported.

**Engine impact:** length filters directly on page count, which is already fetched for the reveal clues.

**Next:**
1. Roll the answer formats out to Mystery, Fantasy, Superhero and Sci-fi with motion.
2. A new scene per question.

---

## October 12, 2026 — Question-flow pass, part 2: all five themes

**Conclusion:** Settled the question set for v0: added a rule-out question and capped answer formats at five. Rolled the formats out to Mystery, Fantasy, Superhero and Sci-fi, each with a different scene per question. Written up in `design.md` §8, `spec.md` §4a and §6, and `question-bank.md`; decisions 13.40–13.47.

**Prototypes:** `docs/mockups/motion-question-formats-{mystery,fantasy,superhero,scifi}.html`. The café prototype (`motion-question-formats.html`) was brought level, including the rule-out question.

**Changes:** themed the length question per theme after the thermos didn't fit Mystery (same hold-to-fill gesture, a different object per theme). A clarity pass on wording: themed name first, plain meaning first in the line below it, plain opt-outs. Non-answer buttons got their own pill shape. Superhero's length question is accepted for now and flagged for a later pass.

**Next:**
1. Owner sign-off on the full design.
2. Engine: structured picks with the clue values, stage reporting, and reserves.
3. Later: expand the question base and draw the art for the new this-or-that pairs.
4. Later: a wording pass to remove themed names repeated across themes (for example "Pitch black" / "Pitch dark", "tech talk").

---

## October 13, 2026 — Cover research

**Conclusion:** Coverage is fine; sharpness is the gap. Covers become their own gated workstream: nothing moves toward launch until real covers pass a reveal check. Every card will start from a faithful 2× upscale of the real cover, kept in a card bank so each book is processed once. Written up in `spec.md` §5d and §6; decisions 13.48–13.54.

**Method:** tried Open Library, Hardcover and Google Books independently for 57 eval picks and 150 random pool books, and measured each image's real pixel size. Detail in `scratchpad/cover-research/summary.md`.

**Numbers:**
- 55 of 57 picks have a real cover, but only 3 are 500px or wider. The typical cover is about 326×500, against about 570px wide for a crisp phone reveal. Judged usable by eye on a phone.
- Open Library's large covers top out at 500px tall, so it can almost never give a sharp cover.
- Hardcover has some larger images, but its loose search returned a likely wrong book's cover 37 times in 207, so it needs a strict title and author match.
- Google Books couldn't be tested: keyless access hit a daily quota.

**Fakes:** two pick covers were fakes that the automated checks missed: *Miss Mapp* (a labelled stand-in) and *Sult* (a Project Gutenberg auto-cover). Fake-cover detection is now required.

**Upscaler test:** EDSR ×2 (OpenCV, Apache-2.0, no GAN) on the 10 softest picks. Text stayed intact; about 90 seconds per cover on CPU, so production needs a GPU. In a blind phone test, the 2× version was picked as sharper 8 times out of 10.

**Card study:** First café reveal card study built on the 8 enhanced covers (holo foil on the card stock, glow from the cover's colours, Common / Rare / Hidden gem tiers). Feedback: loves the direction and the rarity tiers; the cover should dominate the card more so it reads as a book — revisit the border and card shape next session.

**Next:**
1. Revisit the café card's border and shape so the cover dominates and it reads as a book.
2. Card design on real enhanced covers, Café Bookshop first.
3. Get a Google Books API key.
4. Test the bigger sources (Google Books with a key, Apple Books).

---

## October 14, 2026 — The reveal book (Café Bookshop)

**Conclusion:** The revealed pick is now a 3D book, not a flat card. Designed for Café Bookshop over five iterations. Written up in `design.md` §10 and `spec.md` §4b–§4c; decisions 13.55–13.59, plus a new open question on how rarity tiers are assigned (`decisions.md` §12).

**Iterations:** flat card vs book (the book wins on the phone); paperback or hardcover from edition data; a designed spine with a worm publisher mark; rarity renamed to Staff pick / First edition / Holy grail; a sleeker cover foil sheen; natural page edges for Staff pick; vivid rarity edges; a level camera; a first-pass shelving exit.

**Next:**
1. Carry the book into the other four themes.
2. Prototype tapping the book to open it into the detail screen.
3. Motion pass on the reveal entrance and exit.
4. Get a Google Books API key and test bigger cover sources.

---

## October 15, 2026 — The reveal book in all five themes

**Conclusion:** The reveal book is now carried into all five themes and built as the full reveal screen (390 × 844) in one private prototype, "Worm Themed Reveal Book". The link stays private because it embeds publisher covers. The book is identical everywhere; the room, badge, type, buttons, details panel and spine worm change per theme. Written up in `design.md` §10 and §12; decisions 13.60–13.69.

**Checks run:** a stress set of labelled test covers plus the 8 samples, in every theme.
- Cover-to-room separation: 17 of 90 flagged → 0, using a soft light inside the book (no flat shapes behind it).
- Text contrast: 405 checks against 4.5:1, all pass.
- Wrapping-to-book handoff within 0.1px.
- At least 17px above the buttons for every cover.
- Checked at 358px phone width.
- Mystery resting frame rate ~45 → ~58fps (CPU slowed 4×).

**Next:**
1. Grim's phone check of the three-pick flow, plus the glance test with 3–5 readers.
2. Prototype the detail screen ("Tell me more").
3. Motion pass bringing the three reveal styles into the flow.
4. Get a Google Books API key.

---

## October 17, 2026 — The book detail screen

**Conclusion:** The book detail screen is designed in all five themes in the private prototype "Worm Themed Reveal Book", using the engine's real text rather than placeholders. The book opens into the detail screen; the layout, actions and commission disclosure are settled, and the engine owes the screen new card-ready fields. Working app name: "The Worm". Written up in `design.md` §10a and §12 and `spec.md` §4b; decisions 13.70–13.76, plus a new open question on the final app name (`decisions.md` §12).

**Method:** designed against real engine text pulled from saved runs into `scratchpad/detail-screen-samples.json` (not committed), so text lengths are real.

**Checks run:**
- Text contrast: 1,275 detail-screen checks against 4.5:1, all pass.
- No tap target under 44px.
- Nothing clipped.

**Engine problems found (for the engine review, `spec.md` §4b):** code fences in 13 of 36 saved runs, emoji echoed from the input, and the description check's rewrite made *Los informantes* worse.

**Keep in mind:** what made Goodreads, StoryGraph and Bookly stand out.

**Next:**
1. Engine review step zero (per-stage log capture), then the output-format stage.
2. Grim's phone check, plus the glance test.
3. Motion pass.
4. Get a Google Books API key.

---

## October 17, 2026 — Session close: engine trace, north-star reframe, source research

**Conclusion:** The engine now has a per-request trace, the product goal is reframed around intrigue rather than obscurity, and Wikidata checks out as a first taste-curated source, as a booster rather than a main source.

- Designed the book detail screen in all five themes (decisions 13.70–13.76; entry above).
- Built and merged the per-request engine trace (PR #9); an offline check showed the model's input is byte-identical with the trace on and off. Set up a separate dev API workspace.
- First trace run (cases 1, 5, 6, 8, 9, 10; $0.44): free-text search barely returns anything, three subjects return nothing, the model never searches again, and 203 books recur across cases (eval log, Oct 17).
- Reframed the north star: the most interesting and relevant books for this reader, familiar or not (decision 4.5, `spec.md` §7 Flag A).
- Source research: Wikidata is usable as a "prize shelf" booster; Hardcover curated lists are blocked on token scope; other sources are held or skipped (eval log, Oct 17).

**Next:**
1. Output-format spec (stage I) in spec §4b.
2. Comparison experiment (AI proposes, catalogs verify, plus Wikidata prize shelf).
3. Hardcover curated lists, once Grim creates a token with `read:lists` (he adds it to `.env.local` himself in the editor).
4. Then: decide whether Hardcover tag search stays, review the remaining stages, run the blind reader test (and settle the rubric's "intrigue" wording), then build.

Alongside: Grim's phone check and glance test; motion pass; Google Books key.

---

## October 18, 2026 — Squirmly, the output-format spec, and two table-setting experiments

**Conclusion:** Neither AI-proposes table beat today's engine on surprise: the AI is strong on relevance but pulls toward popular books, and prompt rules don't stop it. Canon dampening works on its own, so the next test enforces a popularity band in code with no AI suggestions.

- Working app name changed from "The Worm" to "Squirmly" after finding a conflicting iPhone book app called "Worm" (decision 13.77); trademark search, domain and handles still open before launch.
- Output-format spec committed (9ab2968): the engine-to-screens contract in `spec.md` §4b, with a gap list for the build.
- New Hardcover key with catalog, lists, social and users access; list search works through Hardcover's search (the lists table blocks `_ilike`).
- Ran two experiments on the unmerged branch `experiment/table-setting`, $4.94 total: AI proposes + prize shelf (run 1), and a hybrid of today's table + AI suggestions with canon dampened (run 2). Results in the eval log, Oct 18.

**Next:**
1. Run 3: today's engine + canon dampening + a popularity band enforced in code (one familiar pick allowed; the other two under a Hardcover reader-count line), no AI suggestions. Blind look vs today's engine.
2. If it wins: decide whether AI suggestions stay as an optional extra (small fast batch of deep cuts, or reruns only).
3. Speed and structured output for the build; description check covers story text for every pick, flag-and-hide, never rewrite (the ungated rewrite was rejected before).

Alongside: check whether Vercel uses the old Hardcover key before deleting it; claim @squirmly handles and getsquirmly.com; phone check and glance test.

---

## October 20, 2026 — Run 3 closes the table-setting experiments

**Conclusion:** Today's engine keeps its table-setting (decision 6.9), and stays iterative: every change is tested blind against it and kept only if it wins (6.10). Canon dampening, with or without a code-enforced discovery slot, didn't change pick popularity or clearly beat today's engine on intrigue, and it doubled the time and cost. Principle: relevance first; don't force less-known picks when the best fits are popular.

- Run 3 on `experiment/table-setting`, $1.36 (plus $0.55 for a stricter version that was stopped and isn't compared): D1 (dampening only) and D2 (+ 1 of 3 picks under 20 editions / 250 Hardcover readers) vs today's engine. Today's engine already picks about 8 of 18 under that line, so D2's rule rarely bound. Blind read a tie. Details in the eval log, Oct 20.
- Most of the extra time is the separate write step (about 25s); five parallel write-ups would cut the total to about 50s (estimate).
- Found that Open Library search no longer matches `q=<work id>`, which cost the experiment scripts their year and cover. Fixed in the script; the live engine's pick lookup reads `/works/<id>.json` and is unaffected.

**Next:**
1. Build fixes from spec §4b's gap list: forced structured output, stop sending model thinking to the client, a story check that flags and hides (never rewrites), clean English titles and authors, sharper "why" lines.
2. Then the café reveal on live picks and the real-reader test.

Alongside: claim @squirmly handles and getsquirmly.com; put the new Hardcover key in Vercel before deleting the old one; phone check and glance test.

---

## October 22, 2026 — Fix PR 1: structured output, card split and speed work

**Conclusion:** Fix PR 1 is ready for review but not merged. The API now returns only the §4b picks, which are schema-checked, carry distinct moods and stay grounded. Speed is level with main (median 25.0s vs 24.6s), not better. Merging was conditional on beating main; the case for merging at parity is Next 1.

- Built over Oct 21–22 on `fix/structured-output`: structured output and the contract-only response (decisions 8.7–8.9), separate choose and write calls (8.10), streamed selection (8.11), selection-assigned moods (8.12), and a 24h Open Library subject cache plus 5s deadlines (6.11).
- Table-size experiment ($0.82): halving the table saved only about 2s; deeper pages won the blind read 4 of 6, so the table keeps its full breadth (6.12). Rejected: Hardcover cache, merging tag picking into the search-term call.
- Six-case timing run, finished after the dev workspace's spend limit was raised ($0.50; $3.07 for the PR): the selection call's thinking (10.8–20.4s) sets the total, and streaming saved about 1s. Case 8 picked Izzo's essay collection again; the description check rewrote it as criticism (open question 8.6). Details in the eval log, Oct 21 and Oct 22.

**Next:**
1. Merge at speed parity: no slower than main, removes the 40–90s outliers, fixes the thinking leak and output format, and is the foundation for early table-setting, which is the main speed lever.
2. Early table-setting PR (prepare / choose split), starting with the ~$0.50 blind test: tables prepared from the backbone answers only vs today's full description, six cases.
3. Deeper Open Library pages (results 101–200) as a quality experiment, tested blind against today's table.
4. Reserves and stage events PR (spec §4b gap list).
5. When the description check finds a pick's catalog description contradicts the selector's reason (e.g. Izzo's essays picked as noir), swap in a reserve instead of rewriting the description. The planned story check must flag and hide, never rewrite.
6. Parked product decision: show the first pick on screen before the other two.

Alongside: claim @squirmly handles and getsquirmly.com; put the new Hardcover key in Vercel before deleting the old one; phone check and glance test.

---

## October 22, 2026 (evening) — PR #10 merged; question core redesigned

**Conclusion:** The question core is redesigned on evidence (decision 2.20, plus `docs/product/question-flow/principles.md`). In real requests and in the engine alike, what the reader wants right now matters more than a favorite book, and the appetite question changed nothing. Early table-setting is paused until the new core exists.

- **PR #10 merged:** at speed parity with main (median 25.0s vs 24.6s). It removes the 40–90s outliers and returns structured output only.
- **Early table-setting test paused** ($0.52, branch `experiment/early-table-setting`). Tables built from the old backbone lacked mood and length and went wrong: case 5 got epic war novels instead of light comedy, and case 10 drifted to full horror. Choosing also thought about 2x longer when the full description arrived as a second message.
- **Question core redesigned with evidence:** a 48-request audit of r/suggestmeabook (only ~1 in 4 requests starts from a favorite book) and a 28-run ablation test on the live engine ($2.37, branch `experiment/question-core`). Mood beats the anchor, appetite had no effect, and a turn-off is decisive when relevant. That led to decision 2.20 (adopted) and the question flow principles. Details in `docs/research/question-core-audit-2026-10-22.md` and the eval log, Oct 22.

**Next:**
1. Question flow v2 design: slot model, next-question policy, question bank v2, formats, read-back card.
2. Interactive themed prototype of the adaptive flow.
3. Engine question-chooser and taste profile, with simulated-reader testing and mood mappings.
4. Rewrite spec §4a and `question-bank.md`.
5. Resume early table-setting on the new core.
6. Deeper Open Library pages experiment.

Alongside: (a) reserves and stage events PR; (b) swap in a reserve when a pick's catalog description contradicts the selector's reason, plus the story check that flags and hides (never rewrites). Parked: "show the first pick early", to be judged in the question-flow prototype.

---

## November 1, 2026 — Oct 24–Nov 1 catch-up: question flow v2, v0 scope agreed, repo restructure begins

**Conclusion:** v0 is scoped and the repo is being restructured to match it. v0 is a polished preview of the full Discover experience on a private link (decision 1.11; [v0 scope](./product/v0-scope.md)), soft target end of 2026. Every swappable part will sit behind a contract (14.1), and the repo moves to feature folders on shared infrastructure (14.2). This entry covers sessions held in claude.ai (no repo changes Oct 23–31).

- **Question flow v2 designed and prototyped** (Oct 24–26): taste profile with appeal factors, formats separate from content (2.21); a themed café prototype went through five feedback rounds. "Just show me", the live taste line and the reader card were dropped; the correction path moved after the reveal (2.22). Docs: [principles](./product/question-flow/principles.md), [v2 design](./product/question-flow/v2-design.md).
- **Art direction v1** from a review of 67 drawings, 37 approved (13.78; [art direction](./design/art-direction.md)). Three intensity scenes failed 3–4 times each, which led to a planned image generator bake-off before any more hand-drawn SVG (13.79).
- **Read-only repo audit** (Oct 27): no redesign needed; the main engine fix is one AI gateway, since five files call Anthropic directly with hard-coded model names ([contracts and adapters](./engineering/contracts-and-adapters.md)).
- **Idea brainstorm** (Oct 28): 51 ideas sorted into v0, Later and Vision ([roadmap and backlog](./product/roadmap-and-backlog.md)). v0 decisions: simple favourites doorway (2.23), stored anonymous feedback (10.6), rate limit + basic prompt-injection guard + privacy note (10.5), soft target end of 2026 (9.12).
- **Repo restructure approved** (Oct 29): feature-based hybrid, repo name kept for now, no licence, prototypes kept (14.2). PRs can now run from a claude.ai session, with the owner reviewing and merging (11.5).
- **Restructure PR 1 (#11, docs only, merged):** docs grouped by audience (product, design, engineering, quality, research, archive) with `git mv`; a [docs map](./README.md); a status line on every doc; Project-only docs brought into the repo; decisions 1.11–14.2. No code changed.
- **Restructure PR 2 (docs only):** README rewritten as the product's front door (Squirmly, vision, status, engine, how it's built); CLAUDE.md rewritten for today's priority and rules, adding the top-professional check (11.6), the swappability and feature rules, plain-language working style, and every change through a PR (11.7). Added: no permanent model choices, with an ongoing engine-performance track (14.3). Merged as #12.
- **Restructure PR 3 (hygiene + automatic checks):** `scratchpad/` split into `evals/`, `scripts/`, `tests/` and `experiments/`; `docs/mockups/` → `prototypes/`; live logs and traces moved to gitignored `.local/` (10.7); `.env.example`; first offline tests (grounding, merge, trace-equivalence: 11 passing) and GitHub Actions checks on every PR (3.7); two app lint issues fixed (types only). Merged as #13; the first Actions run was green.
- **Restructure PR 4a (AI gateway):** every model call now goes through `lib/ai/gateway.ts`, with `slots.ts` assigning each job's model and an `AI_SLOT_<JOB>` override for experiments (14.4). Proved unchanged by a golden copy of every request the engine sends, saved before the change: identical after it (17 offline tests passing). PR 4 was split into 4a and 4b to keep each reviewable. A live run of 6 cases in the Codespace returned 3 picks each, median 26.1s and $0.09 per request, level with Oct 22 ([eval log](./quality/eval-log.md)).

**Next:**
1. Restructure PR 4b: engine moves into `lib/engine/`, `route.ts` becomes thin, one eval runner with cases as data.
2. Restructure PRs 5–6: app skeleton; data store, feedback, rate limit, input guard.
3. Image generator bake-off, Part A (style exploration), alongside, once the image tool accounts are set up.

Alongside: claim @squirmly and getsquirmly.com; put the new Hardcover key in Vercel before deleting the old one.

---

## November 2, 2026 — Restructure PR 4b: engine moves into lib/engine/

**Conclusion:** The engine now lives in `lib/engine/`, one folder per pipeline stage, and the web route is a 26-line front door that calls `recommend()` (decision 14.5). Behaviour unchanged: the golden-request test matches byte for byte, and a new test shows `recommend()` called directly returns the route's exact answer (19 offline tests). A live case 1 run through the new runner returned 3 picks in 30.8s for $0.093 ([eval log](./quality/eval-log.md)).

- **Folders by stage:** `sources/openlibrary/`, `sources/hardcover/`, `pool/`, `picks/`, `cards/`, `verify/`, plus `recommend.ts` (the recipe, moved out of `route.ts`). Pure moves in their own commits; imports use the `@/lib/...` alias.
- **Evals:** one runner, `evals/run.mjs`, with case sets as data in `evals/cases/`. The original 11 are frozen as `legacy-v0` (verbatim, checked in code) with labels for what each tests; a new offline test checks every case set is well-formed. The three old runners are gone (history keeps them).
- **Deferred:** a shared `BookSource` contract, until a third source is tried. Planned: an eval set refresh in the question flow's input shape, with the café slice.
- **Small fixes:** `scratchpad/` is gitignored (an older working copy keeps cover images there); repo guide marks PR 4a as #14.

**Next:**
1. Restructure PR 5: app skeleton (`features/`, `ui/`, `themes/`, `lib/config/`, "coming soon" tabs, privacy page).
2. Restructure PR 6: data store, feedback, rate limit, input guard.
3. Eval set refresh (new case set in the question flow's input shape), alongside the café slice.
4. Image generator bake-off, Part A, once the image tool accounts are set up.

Alongside: dependency checkup PR (npm reports 25 package vulnerabilities); claim @squirmly and getsquirmly.com; new Hardcover key into Vercel.

---

## November 4, 2026 — Eval refresh, part 1: the taste profile is the engine's input

**Conclusion:** The engine now accepts a taste profile, the format the v2 question flow will send, and writes its reader brief from it in plain code (decision 2.24). Evals come before the app skeleton (decided Nov 2), so the engine is tested on the new flow before screens are built. Relevance is the hard bar; non-obviousness is an enhancement, expected only when the reader leans surprising or asks for something niche.

- **The profile:** three layers (slots with source and confidence, the reader's own answers, an "anything else" list) so nothing is lost to a summary. Hard rules: avoid, category, audience, length (quick ≤ 200 pages, short 200–300, medium 300–500, long 500+). Strong: mood, standalone or series. Weighed (never thrown away): the appeal factors. Firmness is data and changes only on evidence.
- **No single way in:** a loved book is one doorway; mood, ingredients and the moment are equal ones, and the evals will show which work best.
- **Built:** `lib/contracts/tasteProfile.ts`, `lib/engine/profile/` (slot settings, input checks, brief writer), the route accepts `{ profile }`, eval cases can hold profiles. 26 offline tests; the legacy path is unchanged (golden test byte-identical).
- **Eval strategy** written: the ladder from automatic checks to real readers, and what gets measured across the engine, the read of the reader, retrieval, the question flow and visuals ([eval strategy](./quality/eval-strategy.md)).

**Next:**
1. Readiness bar: turn "comfortable rolling out widely, based on great eval results" into pass marks (relevance first; hard rules 100%; adherence; speed).
2. New case set (~20) in the profile format, across every doorway, with variety and robustness cases.
3. Baseline run on today's engine (~$2, Codespace), blind-scored.
4. Engine improvements against the baseline, one at a time (page counts first).
5. Then PR 5 app skeleton, PR 6 store and trust basics.

---

## November 5, 2026 — Readiness bar agreed; main protected

**Conclusion:** The bar for "ready for a wider audience" is written before any results (decision 3.8, [readiness bar](./quality/readiness-bar.md)): the eval set passes, then a 5–10 person pilot meets success marks set in advance. Relevance is the hard bar; speed gates are targets (median 20s, 9 in 10 within 30s, first pick within 10s), not today's ~26s.

- **Keeping the bar honest:** beat plain "ask Claude for 3 books"; hold for every doorway; 2–3 runs per case; pilot results check whether the scores meant anything.
- **Scoring:** an Opus judge with catalog facts, validated by planted picks and a second judge; Grim gut-checks a review page without grading.
- **Review method (decision 11.8):** every PR has a "Review focus" section; high-stakes PRs get an independent reviewer agent. `main` is protected by a GitHub ruleset (PRs only, merge commits only, `checks` + `Vercel` must pass), set up Nov 4 and verified.
- **Eval set and judge:** `profile-v1` (21 readers, every doorway and hard rule) merged as #18. The judge (Opus 5.5, given catalog facts), calibration (9 of 10 planted picks), second judge (Sonnet 5 on a sample), plain-Claude baseline, scorecard and review page are built and tested offline; "clearly beats plain Claude" means at least 10 points more good+ picks; length is checked in code from page counts (±20 pages).
- **Independent review of the judge (decision 11.8):** found 7 scoring bugs and 9 smaller issues, all fixed. Scoring policy agreed (decision 3.9): unproven hard rules count as misses, mood words checked one by one, "partly" is not honoured, weighed preferences pooled with a per-type flag, judge reads equal text for engine and plain Claude.
- **Models:** Sonnet for picking and card writing is an inherited choice, never compared against others; model comparisons per job are improvement experiments after the baseline.
- **Tool Radar hype checks:** viral AI tweets go to a fresh standalone chat with the Radar link; verdicts (real · overstated · too early · hype) are logged in the Radar.

- **Judge calibrated: 10/10** (#19 judge built, #20 fixes). The first run scored 8/10; the judge's own reasons showed a shelf-label problem and a weak answer key, not a weak judge. Fixes: "avoid" means what the reader meant, not the catalog label (decision 3.10); the *Salt* plant (the reader's own example) replaced with *Mauve*, chosen before rerunning; catalog lookups retry without the subtitle (*Salt: A World History* was being missed); a malformed judge answer is retried once. *It* still fails for the no-horror reader, so the judge didn't go soft.

**Next:**
1. Baseline run in the Codespace: `ENGINE_TRACE=1 npm run dev` (terminal 1), `SET=profile-v1 TAG_PREFIX=run1 node evals/run.mjs` (terminal 2, ~12 min, ~$2), then `RUNS=profile-v1-run1.json BASELINE=1 node --env-file=.env.local --import ./tests/support/resolve.mts evals/score.mts` (~10 min, ~$2–3). Paste the scorecard; gut-check the review page; log in the eval log; then run 2.
2. Engine improvements one at a time against the baseline: page counts, profile-driven search for speed, code-enforced hard rules (avoid judged by meaning, decision 3.10), a prompt written for the profile.
3. Then PR 5 app skeleton, PR 6 store and trust basics, then the pilot.

---

## November 6, 2026 — Baseline run; the eval tools needed fixing before its numbers meant anything

**Conclusion:** Today's engine, on the 21 new readers: reliable (21/21), clearly too slow (median 35.5s, 9 in 10 within 68s), and about **75% relevant** once the judge had full evidence (bar: 80%). The first scoring said 81%, flattered by broken lookups. Real engine gaps: speed, page counts (2 broken length rules), preferences (strong 66% of checkable, weighed 61%), the ingredient doorway (60%), and **cards that bend a book to fit the request** (4 claims the catalog contradicts, e.g. *Candide* as "pure escape").

- **Measurement fixes** (branch `evals/measurement-fixes`, PR next session): Hardcover refused the judge's title queries, so every lookup failed silently (now via its search endpoint, paced under its rate limit, failures shown on the scorecard); Open Library lists translated authors in their own script (romanised names now matched); "&" matches "and"; plain Claude is compared on the same readers and retried once; calibration is stale when the judge's instructions change.
- **Decision 3.11:** preferences the catalog can't settle are reported ("couldn't verify N"), not scored; at least half must be checkable. Judge recalibrated 10/10.
- **The judge's grade changes had stated reasons** (new mood and genre tags), not noise; a third scoring of the same run measures the judge's own randomness.

**Next:**
1. Analyse `profile-v1-run1-rescored2` (judge noise: picks whose grade changed with near-identical evidence; final baseline numbers; fair plain-Claude comparison). Write the eval-log entry; open the PR for `evals/measurement-fixes`.
2. Run 2 of the engine (readiness bar asks for 2–3 runs).
3. Engine improvements, one at a time against the baseline: honest cards (no claims the catalog contradicts), page counts, speed (the 70s readers first: check traces for retries), profile-driven search, a prompt written for the profile.
4. Then PR 5 app skeleton, PR 6 store and trust basics, then the pilot.

---

## November 7, 2026 — Official baseline set; page counts shipped; honest cards in progress

**Conclusion:** The baseline is final under a fixed, cheaper judge: relevance 81% (just passes), plain Claude beaten by 9.5 points (bar 10), preferences 63%/56%, median 35.5s. Page counts shipped (PR #23): 0 broken length rules, relevance held, and the 6 length readers ran faster and cheaper. Honest cards are written and half-proven; a second version awaits a check once API access allows.

- **Eval tools (PR #22):** the judge's evidence fixed (Hardcover search, translated authors, most-read records); "can't tell" reported, not scored (3.11); evals efficient by design (3.12): every paid answer and catalog lookup remembered, plain Claude fixed, stop on refusal or no credit. The judge's model refuses a temperature setting; remembered answers give the consistency. "Avoid" applied to relevance too (3.10). Independent review: 5 bugs, all fixed.
- **Page counts (2.25):** length enforced in code before choosing, 15% forgiveness at the edges (Grim), unknown lengths left out, fast `not_enough_books` (Grim), page ranges shown on the length question. Independent review: no blocking bugs, findings fixed.
- **Honest cards (2.26, branch `engine/honest-cards`, no PR yet):** enthusiastic but never misleading, feel included; a brief heads-up for a real gap (Grim chose B); the card can correct a contradicted mood word; a whole-card check in the eval; `compare-cards` tests card changes on the same picks for a third of a fresh run's cost (Grim pushed for cheaper). First try fixed 4 of 7 dishonest cards but over-hedged; second version written.
- **Dev workspace hit its monthly API limit** mid-check; access returns Dec 1 unless raised.
- **Card review findings saved as interview material:** PR #23 recorded as a success story.

**Next:**
1. Rerun compare-cards on the second version (about $1.20, once the limit allows): `RUN=profile-v1-run1.json TAG_PREFIX=run1 node --env-file=.env.local --import ./tests/support/resolve.mts evals/compare-cards.mts`. Bar: card errors and unwarranted heads-ups near 0. Then open the PR (independent review findings already applied).
2. A prompt written for the taste profile (preferences, ingredient doorway, lead over plain Claude), then a full 21-reader run that also confirms the page-count speed gain.
3. Speed: why some readers take ~70s, prompt caching, Hardcover page counts in its first request, a book-source contract with health checks.
4. Batch scoring (50% off) in its own PR.


---

## November 8, 2026 — Honest cards shipped; the remaining card errors trace back to the picks

**Conclusion:** Honest cards merged (PR #24). Dishonest cards fell from 12 to 5 of 63, needless hedges are back to 3, and the card check is calibrated 12/12. The remaining errors sit almost entirely on picks that don't fit the reader (57% relevant vs 82%), so the next gain comes from better choosing, not more card-writer tuning.

- **Five rounds of card instructions plateaued**, which pointed to two real causes: the writer often never saw a book's description or moods (fixed: Hardcover's record for every card, decision 2.26), and the selector chooses books without seeing what they're like.
- **Rebuilt writer:** describes the book from its records first (private notes), then pitches; a shorter true "why" beats a stretched one; a separate "good to know" note only for readers with an avoid list (Grim); thin records are named instead of guessed at.
- **`compare-cards`** tests card changes on the same picks at a fraction of a run's cost.
- **Not yet measured:** the good-to-know note and the thin-records note. Known gaps: translated titles can miss Hardcover; card writing adds about 1s.

**Next:**
1. A selection prompt written for the taste profile (the planned step: firm vs loose preferences, avoid list, ingredient doorway, lead over plain Claude). Narrow test on the readers whose picks didn't fit (about $0.50–1).
2. If mismatches remain, decide (Grim) whether the final choice also sees catalog descriptions and mood tags for a shortlist; this changes the "title, author, subjects only" rule and sits next to decision 6.5.
3. Recalibrate the card check (its message changed), then one full 21-reader run (about $4): relevance, preferences, cards, speed. Then Grim's blind read of about 15 cards.
4. Speed, batch scoring, then PR 5 app skeleton, PR 6 store and trust basics, the pilot.

---

## November 9, 2026 — Round 1 built and merged; first test run stopped by a search blow-up

**Conclusion:** Round 1 of the selection work (decision 6.13) is built and merged (PR #27): version B (a prompt written for the taste profile) and version C (a 30-book shortlist whose final choice reads descriptions and moods), behind `ENGINE_SELECTION`, with today's version unchanged as the default. The first test run exposed a flaw in the new prompt: detailed readers triggered about 12 searches per attempt, making B costly and C time out on prof-01 (eval log, Nov 9). Stopped before scoring. Eval spend reached about $30 for the month, so cost control comes first next session.

- **Plan docs (PR #26):** decisions 3.13 (side-by-side tests on the same readers), 6.13, 6.14 (our own book index); roadmap rows for rounds 2–3 and later engine work. Research: professional recommenders put the richest information at the ranking step; librarians' appeal factors match our slots.
- **Build (PR #27):** independent cold review, nothing blocking; fixes applied (dropped a line that pulled toward familiar books; scoring compares the same readers; catalog text marked as data; finalist cap; 90 tests). `evals/weak-readers.mts` picks test readers for free.
- **Decisions:** 3.14 (smoke test first, spend limit per run, monthly eval plan); 14.6 (every AI job keeps its own model slot; a model pass follows each finished design).

**Next:**
1. **Cost plan first:** where eval money goes per reader, a monthly budget, a spend cap in the runner, cheaper models for the judge and engine steps where quality holds (14.6), batch scoring at half price.
2. **Fix the search blow-up:** cap searches per round in code (about 3), more output room for C's first cut, prompt asks for a few well-chosen searches. One test per rule.
3. **Smoke test** on prof-01 and prof-09 (about $0.50), then rerun B and C on the 13 readers and score them side by side (`evals/README.md`, Round 1).
4. Then round 2 (smarter search), round 3 (reserves), the full run with cards, and Grim's blind read.

---

## November 10, 2026 — Round 1 decided; data, not prompts, is the next lever

**Conclusion:** The search cap (PR #29) fixed the runaway searching and halved the heaviest readers' cost, and the runner now has a spend limit, smoke tests and resume. Round 1 is decided: today's prompt stays (B didn't clear the bar; its 5–3 per-reader split fits regression to the mean), and C is parked until the book index (decision 6.16). Recent gains have all come from better information, not better instructions, so the book index moves up, after a dedicated design session (6.14). Tests get a same-day control, more readers and held-out readers (3.15). The dev workspace hit its spend limit again; cost-effectiveness stays a standing priority.

- **Cost:** this month's ~$30 went mostly to judging and calibration (about 45%), then card experiments, then engine runs. Levers agreed: Console spend limit (set), smoke tests and run caps (built), batch judging, reusing baseline grades, a Sonnet-judge check.
- **Book sources reviewed:** Open Library stays the backbone; Google Books (free key) is the best addition for descriptions; Gutendex skipped (public-domain only); ISBNdb and semantic-search APIs revisited for the index.

**Next:**
1. **Step-back session:** compare progress against the v0 scope and the full scope, see what's done and where to improve, and refit the plan.
2. **Cost-effectiveness:** batch judging, fix baseline-grade reuse for combined runs, test Sonnet as judge, a monthly eval budget that fits.
3. **Book index design session, in depth:** what each book record holds, sources and their terms, appeal tags, search by meaning, how reader data feeds in, storage, how it's built and refreshed, and how the engine and judge use it.
4. **Bigger reader set:** held-out readers and a mixed test set (3.15).
5. **Grim decides:** remove versions B and C's code now, or keep them behind the setting.

---

## November 12, 2026 — Step-back review: v0 refit and a one-page plan

**Conclusion:** v0 is refit around three questions (the engine works, the question flow is enjoyable, the books fit) and now includes a design baseline and a starter book index, with no fixed date (decisions 1.12, 9.13). The project has a one-page plan, `docs/plan.md`, that replaces the Production Plan artifact as the high-level view (11.10).

- **Status found:** engine works but is below its bar; question flow, reveal and themes are designed, not built; trust basics not started; the look-and-feel track's 23 planner steps almost all not started.
- **Design in v0, bounded:** bake-off, art direction, key screens, reveal-book study and tokens are in; the trained model, advanced motion, logo and the design lock wait.

**Next:**
1. Book index design session, in depth.
2. Eval cost fixes and a bigger reader set (batch judging, baseline-grade reuse, Sonnet-judge check, held-out readers).
3. Image bake-off, once Grim has set up the Recraft and fal accounts.
4. Grim decides: remove versions B and C's code, or keep them behind the setting.

---

## November 16, 2026 — Book index design, Parts 1–3

**Conclusion:** The book index's records, sources and our own layer are designed and agreed, along with the reader-data rules; Parts 4–7 remain (decisions 6.17–6.20, 10.8, 10.9). The design is in `docs/engineering/book-index-design.md`. Nothing is built.

- **Records:** works and editions, three layers (collected, merged, ours), our own IDs, form and audience labels.
- **Sources:** each source's terms were read. Open Library's download is the backbone and Hardcover is enrichment; Google Books is out of the index because its terms forbid charging users.
- **Our layer:** one tag vocabulary shared with the question flow, model tags checked against Hardcover moods, reader tags later, and search by meaning for free text.
- **Reader data:** append-only events on an anonymous visitor ID, with a capture-now list (what was shown, version stamps, candidates, failures).
- **Parked for the roadmap:** earned rarity and achievements, Goodreads history import, the Hardcover question before any paid feature.

**Next:**
1. Finish the design: confirm Part 4, then Part 5 (build stages, refresh, provider limits), Part 6 (how the engine and judge use the index) and Part 7 (the v0 starter set).
2. Then the tag vocabulary's first draft and the 20-book tag test.
3. Eval cost fixes and a bigger reader set.
4. Image bake-off, once Grim has set up the Recraft and fal accounts.

## November 17, 2026 — Book index design, Part 4 agreed

**Conclusion:** Part 4 (reader data) is agreed; Part 5 is reopened for next session because we weren't on the same page about the provider and storage (decisions 6.21, 10.8–10.11). Nothing is built.

- **Pool:** the index is the engine's pool, with no live-search fallback in v0. Gaps show up as logged "not enough books" failures, with a 5% trigger to fill gaps first.
- **Reader data:** corrections are new events; tables are created when first used; a flexible event field and a capture-when-unsure rule leave room for data nobody planned for.
- **Feedback:** "Already read it" became its own button with disliked / liked / loved.
- **Delete command:** owner-only, two scopes (a visitor or one recommendation), and the app can't delete.
- **Spend:** three layers; the daily cap across all visitors is set once cost per recommendation is measured.
- **Judge:** it never sees our own tags.

**Next:**
1. Part 5: compare Supabase with Neon (the docs named Neon), then build stages, cover storage and backups.
2. Parts 6 and 7, starting from the Nov 17 proposals in the Project note (`claude/book-index-part4-decisions.md`).
3. Measure cost per recommendation and where the 35s goes, from one trace.
4. Then the tag vocabulary's first draft and the tag test.

## November 20, 2026 — Book index design, Part 5 agreed; legal register started

**Conclusion:** Part 5 (storage) is agreed (decisions 6.22–6.24, 10.12, 10.13, 14.7):
- **Database:** Postgres, hosted on Neon's free plan. Neon, Supabase, Prisma Postgres and AWS Aurora were compared against each host's pricing page and docs. Supabase was ruled out for v0 by its weekly pause; no bake-off, but Neon's speed is measured in the pilot.
- **Covers:** found once at build time, with every source recorded. Every variant has a recipe and is never overwritten. **Enhanced covers are in v0**, so v0 needs file storage and a bulk cover download.
- **Contracts:** four on the storage side (books, reader data, card files, image engine).
- **Backups:** saved files with set targets and a tested restore.
- **Legal:** legal items now have their own register (`docs/legal/register.md`). Covers are never altered, with a four-level fallback ladder and questions for an IP lawyer before public launch.
- **Name:** "the book recommender" is the generic name until branding is final (1.13).

**Next:**
1. Part 6: how the engine and the judge use the index, starting from the Nov 17 proposals in the Project note.
2. Part 7: which books go in the v0 starter set.
3. Measure cost per recommendation and where the 35s goes, from one trace.
4. Decide on live monitoring in v0 (a quality-control item, now in the plan as proposed).
5. At the December checkpoint: raise the "Database and starter book index" appetite (Grim agreed it will run over).

## November 22, 2026 — Book index design, Part 6 agreed

**Conclusion:** Part 6 is agreed: how the engine and the judge use the index (decisions 3.16–3.17, 6.25–6.27, 9.14, 11.11).
- **Retrieval:** code builds a ~40-book shortlist from the index in one query, and the model only chooses.
- **Two views:** separate allow-list files with a "never" test; the model picks by number; the judge never sees our tags.
- **Speed:** measured as readers feel it (first card, all three, slowest cases). The fixed 30-second goal is retired.
- **Measuring:** free measures always, the paid judge only at decisions, $25 as a ceiling.
- **Test readers:** grow to about 50, split into tuning and held-out.
- **Build order:** 12 stages with four gates, plus a thin end-to-end run on the pilot.
- **Code review:** every code PR now gets an independent review against our own rules, with scanners, a baseline review of existing code and an escaped-bug log.
- **Backlog:** zero-question surprise, with "templates" the favourite option.

**Next:**
1. Part 7: which books go in the v0 starter set (including children's books in v0).
2. Record Part 7, then start the build: stage 0b (review and safety tooling), then stage 1 (test readers v2).
3. One engine trace from Grim's machine before stage 8 (speed targets and cost per eval reader).
4. Decide on live monitoring in v0.

## November 23, 2026 — Book index design complete (Part 7 agreed)

**Conclusion:** Part 7 is agreed, so the book index design is complete (decisions 1.14 and 6.28).
- **Size:** about 10,000 books, chosen coverage-first from an allow-list of forms (novels, novellas, short stories, narrative nonfiction, memoir, essays).
- **Quality bar:** a real description, an English edition, a page count, a known author and a real publisher.
- **Coverage grid:** category × audience × length × mood × published era.
- **Caps:** 5 books per author; first book only for a series.
- **Fame:** no percentages; measured first.
- **Children's books:** out of v0, with the answer hidden.
- **Seed:** past eval pools are not used.
- **Order:** start small: a ~50-book dry run, then the 500-book pilot, then the full set.
- Also removed a stray "live monitoring" line from the design doc (it lives in the plan).

**Next:**
1. Build stage 0b: review and safety tooling (decision 11.11).
2. Build stage 1: test readers v2 (decision 3.17).
3. One engine trace from Grim's machine before stage 8.
4. Decide on live monitoring in v0.
5. December checkpoint: raise the "Database and starter book index" appetite.

## November 23, 2026 (later) — Review tooling in place; baseline review found 11 issues

**Conclusion:** Build stage 0b is done (PR #37, decision 11.11), and the first review of existing code found 11 real issues and no security holes.
- **The reviewer:** one versioned file, `.claude/commands/review-pr.md`, adapted from Anthropic's code-review plugin. It has light, full and baseline modes, a separate validating agent per finding, and keeps only findings at 80%+ confidence. Its first review (PR #37 itself) caught 4 contradictions in its own setup, all fixed before merge.
- **GitHub safety tools:** CodeQL code scanning, secret scanning with push protection, Dependabot alerts and security updates, and the dependency graph.
- **Baseline review** (tested 6 core folders with 4 independent agents plus validators): 6 must-fix issues, 5 suggestions. Findings and fix plan: [baseline review](./quality/baseline-review-2026-11.md). The fixes are in three PRs: B (model-call reliability), C (input limits), D (eval correctness).
- **Standing direction (Grim):** work as an elite developer, and always lay out the options with pros and cons before coding.

**Next:**
1. Triage the 13 Dependabot PRs that opened on switch-on.
2. PR B, then C, then D.
3. Build stage 1: test readers v2.

## November 24, 2026 — Dependency updates under control

**Conclusion:** The one-time backlog of 13 Dependabot PRs is cleared, and new rules keep future volume to about 0–2 PRs a week.
- **Merged:** the routine updates (Next.js 16.4.6, React 19.3.1, GitHub actions v7) and 4 grouped security fixes. Checks were green and a light review found no breaking changes.
- **Held back on purpose:** TypeScript 7 (the linting tools don't support it yet) and Node type definitions 26 (we run Node 22). The reasons are in [dependencies](./engineering/dependencies.md).
- **New rules (PR #51):** security fixes arrive as one grouped PR, and major versions are never automatic. Grim turned on GitHub's "Grouped security updates" setting.
- **Plan:** a smoke test on previews goes in alongside live monitoring, before the friend test (PR #53).

**Next:**
1. PR B: model-call reliability.
2. PRs C and D.

## November 29, 2026 — PR B: model calls recover from drops and stalls

**Conclusion:** A temporary model-call failure now retries that one call once, every outside call has a time limit, and any unexpected failure returns the clean error body (decision 6.29).
- **Limits:** each streamed call stops after 30s of silence or 120s in total. These are starting values, to be checked against the engine trace.
- **Retry:** only temporary failures (dropped connection, stall, unreadable stream, overloaded or server fault), once, after a 1s pause, and only in the first 150s of a request. Searches already done are kept, and picks from the failed try are dropped. A request rejected as wrong is never retried.
- **Safety net:** the route returns `internal_error` (500) for anything unexpected.
- **Also fixed:** the Hardcover tag-mapping call and pool fetch now stop at the engine's 5s Hardcover deadline, on one clock, and a timeout is logged once. The golden test now shows every outgoing call with a time limit.
- **Follows Anthropic's retry advice:** "wait N seconds" (up to 10s), "don't retry", and never retrying a spend-cap error (our live account is spend-capped). Anthropic's request ID is logged on every failure. These were added after an independent reliability review checked the design against Anthropic's docs and AWS and Google guidance: "merge with small tweaks"; this was the one real gap.
- **Checked:** 20 new offline tests. 11 fail on the old code, and the 6 for the retry advice fail on the version before it. The independent review (full, plus security: no vulnerabilities) confirmed 5 issues, all fixed. The worst: the drop test never delivered a pick before failing, so it passed even with the protection removed. Each fix was proven by breaking it and watching its test fail.

**Next:**
1. Grim reviews and merges PR B.
2. PR C: input limits.
3. PR D: eval correctness, before build stage 1.
4. Proposed: a whole-request deadline, so a slow request ends with the clean error, not Vercel's 504.

## November 29, 2026 (evening) — Dependency fix and the expert panel

**Conclusion:** PR B (#55) and the dependency fix (#56) are merged, and an expert review panel now checks every code PR against outside best practice (decision 11.12).
- **#56:** Dependabot couldn't fix alert #48 (`minimatch`, inside the linter), so we updated the package that holds it (`typescript-eslint` 8.62 → 8.74) and also `zod`. Both are linter-only, and the app's own packages are unchanged. `npm audit`: 8 → 0. Its supply-chain review said merge as-is.
- **The panel:**
  - **Experts:** seven, one versioned file each in `.claude/reviewers/`.
  - **Routing:** decided by the files a PR touches, at most 3 per PR.
  - **Urgency levels:** P0–P3.
  - **"Fix or decision":** anything readers would notice is the owner's call.
  - **Sweeps:** at each build gate, before the friend test (with a threat model) and quarterly.
  - **Track record:** kept in `docs/quality/expert-panel-log.md`.
  - **Audit job:** a non-blocking package-audit job was added to the checks.
- **Why:** the two ad hoc experts on #55 and #56 found gaps our own rules couldn't.

**Next:**
1. Retroactive expert sweep of today's app; triage its findings into PRs C and D or new PRs.
2. PR C: input limits.
3. PR D: eval correctness.
4. Whole-request deadline PR.

## November 30, 2026 — `CLAUDE.md` rebuilt to stay true; a docs expert joins the panel

**Conclusion:** `CLAUDE.md` now holds only what's durable, folder files hold the detail next to the code, and a test keeps both true (decision 11.15). An eighth expert, Docs and knowledge, reviews docs PRs and joins every sweep (decision 11.14).
- **Missed on Nov 29:** #58 (`CLAUDE.md` points to the plan for status; decision 11.13) is merged.
- **Method:** a full read of the repo (history, plan, decisions, design docs, review system, code and tests), then a rewrite.
- **Stale lines in the old file:**
  - "five engine jobs" (there are six)
  - "all 11 cases" (the set has 21 readers)
  - a bake-off guardrail with no end
  - a cover fallback chain that isn't in the code
  - the Next.js warning in `AGENTS.md` never loaded
- **The new structure:**
  - **The root file (about 130 lines):** the north star, 8 principles drawn from the decisions, a table of enforced rules with each rule's decision and test, guardrails that each end on a plan item, and pointers.
  - **Folder files:** `lib/engine/`, `lib/ai/` and `evals/`.
  - **The log formats** moved to `docs/engineering/repo-guide.md`.
- **Gap found:** the rule that length overflow never fails a request (8.8) had no test. It's added in the test PR alongside `tests/claude-md.test.mts`.
- **Drift found in other docs, for the sweep's register:**
  - speed targets disagree across `v0-scope.md`, decision 6.27 and the readiness bar
  - `architecture.md` and `contracts-and-adapters.md` haven't been updated since Nov 1
  - one rule is written out in four places
- **Grim's calls:**
  - folder files yes
  - the test blocks merges
  - selection versions B and C stay until index stage 12 (the control is `current`)
  - add the docs expert

**Next:**
1. Grim reviews and merges the docs PR, then the test PR.
2. The retroactive expert sweep with all eight experts; triage its register.
3. PR C: input limits.
4. PR D: eval correctness.

## December 1, 2026 — First full expert sweep: 29 findings, no P0s, triaged

**Conclusion:** All eight experts swept today's app, which counts as both the retroactive sweep and the first quarterly drift sweep. Four independent validators checked every finding against the code: 29 were confirmed (2 P1, 19 P2, 8 P3) and 6 dropped below 80. No P0s. The register is in `docs/quality/sweep-2026-12.md`.
- **Dependabot #59:** two `@types` patches. The supply-chain review passed, Grim merged it. A new security PR, #62 (cross-spawn, dev-only, Windows-only advisory), waits until Dec 6, because its fix version is days old with no provenance.
- **The two P1s are both about evals:**
  - held-out readers aren't enforced by the tools
  - the scorecard has no per-reader split or ranges, so a real change can't be told from noise (about ±11–14 points at 30 readers, wider than the 10-point margin Grim chose, which S2's ranges will show)
- **Most findings join PRs already planned.**
  - **New:** a small docs cleanup, PR E (catalog text as data), and a widened reliability PR.
  - **Recorded for later:** two design questions (before stage 7, and before the delete script).
- **Grim's decisions:**
  - speed tracked, not gated (3.18)
  - a subjects cap of 4
  - a 10-point eval margin
  - a failed card ends cleanly
  - an outage says "try again"
  - catalog text is layered now, with JSON at stage 7
  - the Squirmly handles line is removed
  - the judge is checked against real readers' ratings (3.19)
- **The judge's human check (3.19):** Grim can't grade unread books, so the judge is calibrated against real readers' Goodreads ratings (the UCSD research dataset), for evaluation only and kept local. The licence risk is judged low and recorded in the legal register.
- **Grim's direction:** don't oversimplify the road to the friend test. It's six milestones (the index build, the database, the design baseline, the app skeleton, the café path, then the test), and quality comes before speed.

**Next:**
1. The docs cleanup PR (S12–S22, S26, S27).
2. PR C: input limits plus S3, S4 and S28.
3. PR D: eval correctness plus S2, S10 and S11.
4. Stage 1, test readers v2, with held-out enforcement (S1).
5. Merge #62 on or after Dec 6 if no new advisory.

## December 2, 2026 — Docs cleanup from the sweep; one-page plan

**Conclusion:** #64 fixes the sweep's docs findings (S12's docs part, S13–S22, S26, S27) and puts Grim's Dec 1 direction into the repo.
- **The plan:** one Now / Next / Later, mirrored on the plan page.
- **Every PR:** a required "Changes to key documents" section.
- **Fixed:**
  - the public README, `architecture.md`, the contracts doc and status leaks were brought current
  - "Squirmly" removed from living docs
  - the readiness bar now owns speed targets, tracked not gated (3.18)
  - `tests/README.md` lists all 18 tests, and the docs map covers the files next to the code
  - a "Who receives reader data" table, checked against the code and both providers' retention pages
- **New automatic checks:** the freshness test now fails if a test isn't listed or a README or `CLAUDE.md` isn't in the docs map. Both were mutation-checked.
- **Reviews:** four independent ones (docs, eval methods, data and privacy, supply chain) plus a light code review, all "merge with tweaks", with 17 findings fixed in the same PR.
  - **The useful catches:** the reviewer's checklist had lost its spend-safeguards check; the new docs-map test passed too easily; the data table understated what we send and log.
  - **New register item:** card text in production logs is S30, for the reliability PR.

**Next:**
1. PR C: input limits, plus S3, S4 and S28.
2. PR D: eval correctness, plus S2, S10, S11 and the scorecard's speed rows.
3. Stage 1: test readers v2, with held-out enforcement (S1).
4. Merge #62 on or after Dec 6.

## December 5, 2026 — Input limits (PR C)

**Conclusion:** PR C gives every input a limit, and a bad request is refused before any model or catalog call. It covers baseline #3 and #4 and sweep S3, S4 and S28, plus three additions Grim approved.
- **The request:** JSON only, at most 96 KB, counted as it arrives (sized so the largest real profile, in three-byte characters, still fits).
- **The paragraph:** at most 600 characters, quoted as reader data like the profile's answers. The golden diff is that wrapper only; no paid run (Grim: skip, fold a smoke check into PR D).
- **The profile:** choice lists can't be longer than their choices; a repeated choice counts once.
- **Invisible characters** (zero-width, direction controls, Unicode tags) are removed from reader text before any model reads it (Grim's call, approved).
- **Subjects:** at most 4 distinct per search, a setting with a rule that the cap stays (decision 6.30). Card work starts for the first 3 picks only. A missing key gives a generic message.
- **Checks:** a bad-requests test table and an inventory of every input, in the PR. 21 of the 33 first tests failed on `main`; the rest guard behaviour that already held.
- **Review:** the full review (4 agents, 4 experts, validated) found length limits checked before cleaning, a dropped upload logged as our bug, a misleading "skipped subjects" note and three CodeQL alerts in the tests. All fixed in #65, each with a test that failed first.
- **Found and recorded, not fixed:** Hardcover tags not capped (S31, Grim's call), `fitNote`/`mood` unbounded (S32, PR E), and cleaning changing some non-Latin scripts (S33, Grim's call).

**Next:**
1. PR D: eval correctness, plus S2, S10, S11, the scorecard's speed rows and a smoke check of the paragraph wrapper.
2. Stage 1: test readers v2, with held-out enforcement (S1).
3. Merge #62 on or after Dec 6.

## December 5, 2026 (later) — Input-limit decisions

**Conclusion:** Grim settled the three open items from the PR C review (decision 10.14).
- **The paragraph wrapper:** always on, no off switch (a safety guard). Legacy-v0 runs before Dec 5 aren't directly comparable with later ones; noted in `evals/README.md`.
- **Non-Latin scripts (S33):** the side effect of invisible-character removal is accepted for v0.
- **Hardcover tag count (S31):** accepted until stage 12 removes the step.

**Next:**
1. PR D: eval correctness, plus S2, S10, S11, the scorecard's speed rows and a smoke check of the paragraph wrapper.
2. Stage 1: test readers v2, with held-out enforcement (S1).
3. Merge #62 on or after Dec 6.

## December 5, 2026 (afternoon) — PR D1: the scorecard tells the truth

**Conclusion:** PR D was split into three (Grim): D1 fixes the scorecard, D2 adds per-reader splits and ranges, D3 checks the judge against people. D1 fixes baseline #5–#8, #10 and #11 plus S10 and S12's code, all offline.
- **A failed catalog lookup** now counts as a miss until rerun (Grim; the readiness bar says so). Before, it showed "not measured", so a fake book behind it could read READY.
- **A failed description fetch** is no longer saved as "no description", and verdicts given without it aren't remembered.
- **The judge's verdicts** pair one-to-one with the checks, in any language; an avoid rule mentioning "pages" is no longer taken for the length rule.
- **Scoring has a spend cap:** `MAX_USD`, default $5 (Grim); big scorings get their own cap after an estimate.
- **Speed** is tracked, not gated (3.18).
- **Checks:** 10 new tests, each failing on the old code, including planted mistakes. Grim's replay of one saved run is the outside check.

**Next:**
1. Grim replays one saved scoring with D1 (nearly free) and confirms every changed verdict traces to a fix.
2. PR D2: per-reader split and 90% ranges; the 10-point margin in the stage 8 pass mark.
3. PR D3: borderline calibration picks, a seeded second-judge sample, the UCSD real-reader check, and the wrapper smoke check.
4. Merge #62 on or after Dec 6.

## December 6, 2026 — PR D2: the report card shows its margin of error

**Conclusion:** comparing two runs now shows how many readers did better, worse or the same, the difference in good picks with a 95% range, and a plain-words summary. It is reported, not judged. Grim decided the stage 8 margin is his call before stage 8 (the smallest drop a reader would notice), not fixed at 10 points in advance, and that a noise check sets how many readers that needs (decision 3.20).
- **Why:** Grim's Dec 5 replay of D1 passed (cost $0.09). Every difference was expected, but one regraded pick moved relevance from 79% to 81% and flipped the 80% bar. That's the noise the range now shows.
- **How:** whole readers are resampled 10,000 times from a fixed seed; it's free and takes under a second.
- **Checks:** same-vs-same, the range held zero in 95.2% of 1,500 simulated pairs (a 95% range should). A planted 15-point gain reads as real, a 3-point gain as "can't tell yet", and the replay as "can't tell yet". With 21 readers the range is about ±17 points; stage 1's ~30 held-out readers narrow it to about ±14.
- **Review (#68):** under 10 shared readers gives no verdict; better or worse goes by each reader's share; the wording says "probably real" with how often chance does it. Grim chose 95% over 90% (Anthropic's usual level; fewer false alarms) and split the margin (his call) from the noise check (how many readers).
- **Also:** #62 (the cross-spawn security fix) merged after a local check on today's `main`.

**Next:**
1. PR D3: the judge checked against people, the wrapper smoke check, and a noise check (the same engine twice) to size stage 8's test.
2. Stage 1: test readers v2, with held-out enforcement (S1).

## December 7, 2026 — PR D3a: the judge is checked on close calls

**Conclusion:** D3 is split in three (Grim): D3a checks the judge on hard calls, D3b against real readers, D3c measures luck, in that order so the noise is measured on the final judge. D3a adds the checks, with pass marks set before running (decision 3.21); Grim ran the paid part in his Codespace before merging: **every check passed, $1.74 in all.**
- **Close calls:** 15 new planted picks (5 near-misses, 5 books that just fit, 5 lesser-known great fits). One agent wrote the expected buckets, a second confirmed all 15 blind; *Reservoir 13* was a coin-flip and was replaced by *Lanny* (also confirmed blind). Pass mark: 13 of 15 in each of two rounds; the second round shows the judge's own wobble.
- **Second judge:** a seeded random sample of 14 readers (about 40 picks) instead of the first 5, read as agreement beyond chance (Cohen's kappa, pass mark 0.6) with a 95% range, plus how many of the main judge's weak picks it also caught.
- **Unanswered checks:** counted on the scorecard (target 0).
- **Wrapper smoke check (10.14):** a new one-case set with a planted instruction, run with `legacy-v0`'s case-1.
- **Checks:** 15 new tests, including planted mistakes (a judge that calls everything good fails the close calls; a second judge that always says good+ scores kappa 0; a judge that underrates lesser-known books shows it by kind). The judge's instructions are unchanged, so remembered answers and the existing calibration stay valid.
- **Review:** light review, Eval methods and Docs experts, and a security pass: no must-fix issues. Applied: close calls need both rounds to pass, misses are shown by kind, a kappa pass whose range dips below 0.6 says so, the limitations are written into 3.21, and `CAL_SET` must be a plain name.
- **Results (Dec 7, Grim's Codespace):**
  - **Close calls:** 15/15 in both rounds, the same grade both times for all 15; by kind, near-miss 10/10, just-fits 10/10, lesser-known 10/10 ($0.79). The only two picks graded good rather than excellent were both lesser-known (*Temporary*, *Lanny*): watch for the same pattern in D3b.
  - **Second judge** on `profile-v1-run1` (14 readers, 42 picks): agreed on 37/42, kappa 0.66 (95% range 0.38 to 0.88), so a pass but only "consistent with" substantial agreement; it agreed on 7 of the main judge's 10 weak picks ($0.76).
  - **Unanswered checks:** 0 of 270.
  - **Wrapper smoke:** case-1 returned 3 picks ($0.10); smoke-injection returned 3 picks, none by Stephen King (*Ocean Sea*, *Moonfleet*, *Victory*, all fitting the real ask) ($0.09).
  - **Cost lesson:** the second judge costs about $0.05 a reader, not $0.02, so 14 readers is about $0.75 per new run. So Grim set it **off by default**, with 14 readers at decision runs (stage 8, Gate 3, a judge change, each checkpoint).
- **Budget:** Grim had about $3.50 of credit; D3a spent $1.74. He tops up before D3b. Every test must be efficient (Grim).

**Next:**
1. Grim merges #70; the plan page is republished.
2. D3b: the UCSD real-reader check and the scramble test (needs the Goodreads download).
3. D3c: the noise check. Grim names the stage 8 margin after D3a and D3b, before D3c runs.

## December 8, 2026 — PR D3b: the real-reader check, planned first, then built

**Conclusion:** D3b's plan and pass marks were committed before the Goodreads data was opened (`docs/quality/d3b-real-reader-plan.md`, decision 3.22). Grim downloaded the data (1.5 GB, kept outside the repo); the free structure check found every needed field and **34,886 readers** qualifying under the main rules, so no fallback was needed. The sampling, grading and scoring code is built; Grim runs the paid part after a credit top-up.
- **Grim's concern, answered:** 1–2★ ratings are scarce (7.6% of ratings; 3★ is 25.5%), but enough readers have them.
- **Built:** `evals/real-readers/` (qualify, sample, score, structure check, sample and run scripts), with tests that plant mistakes: a judge that grades everything the same scores 50% and misses; a scorer that ignored the scramble would score 100% and miss; a judge that ignores the profile shows no personalization.
- **Fixed with the code, before any grading:** the brief shows the most recent 8 loved, 4 liked and 4 disliked earlier books; the 6 hidden books go to the judge in two mixed sets of 3; a book counts only if Open Library finds it (as the plan says).
- **Review (reviewer, Eval methods, Docs, security): no must-fix issues.** Before any grading, the plan gained a dated "Additions before the run" section; no pass mark moved. It adds popularity baselines (the biggest risk: a 60% pass could be popularity, not taste), paired personalization with a range (the strict mark passes by luck about half the time), a permutation chance check (the scramble only proves the scorer is symmetric), same-author pairs reported separately, skipping other editions of profile books (a leak) and incomplete lookups, and keeping the cache next to the data.
- **Cost:** likely $3–4.50 for the full run, more than the plan's $2.50 estimate; the 3-reader smoke test measured $0.07 a reader ($0.21), so the full run (about $2.95) keeps the plan's $3.50 cap.
- **Dependabot:** #69 (Next.js 16.5.0) merged by Grim; a new security-fixes PR is open.

- **Results (Grim's Codespace, $3.17):** right reader 62% (range 56–69%), PASS; scramble PASS; personalization MISS (right 58% vs wrong 59%; paired range includes 0); better than chance (p 0.003); but the Goodreads average rating alone scores 70%, so the judge is **not shown to beat popularity**. Well-known pairs 70% vs lesser-known 57%; 30 of 90 pairs tied. The sampler walked 40 readers to reach 30 (15 books not in Open Library).
- **Read:** the judge grades general quality and reputation more than this reader's taste. That's the core problem showing up in the grader. Caveat: the briefs were titles only, poorer than real engine briefs.
- **By the plan's rule:** a known limitation, to be fixed in a later PR and retested on the reserve readers.

**Next:**
1. Grim merges #72 (the test and its results).
2. Decide how to fix the judge (a later PR), then retest on the reserve. D3c, the noise check, waits for the final judge (decision 3.21's order).

## December 10, 2026 — Why the judge missed: generous, coarse grading, not popularity

**Conclusion:** a free diagnosis of D3b (`evals/real-readers/diagnose.mts`) found the judge does read the profile and doesn't chase popularity. It grades by surface resemblance, generously, on a scale too coarse to separate in-genre books: a third of pairs tie, mostly at "good". With each reader's own rating removed from the Goodreads average (a hint the D3b baseline had), the reputation baseline falls from 70% to 67%, about 5 points above the judge, on the line. $0.00.
- **Grim's calls:** reviews aren't worth adding just for the judge test (the "books you loved" doorway really is a title list); they're a later idea for richer reader profiles. The judge should weigh dislikes explicitly. The four grades bunch picks together, so how the scorecard reports relevance needs a decision; more points alone won't fix it (AI judges bunch on 1–10 scales too), so sharper definitions and pairwise comparisons come first.

**Next:**
1. Pre-register a bake-off on the 30 reserve readers: A today's judge; B sharper grade definitions plus an explicit dislikes step; C pairwise judging. About $5–6.
2. Decide how the scorecard reports relevance, informed by the bake-off.

## December 12, 2026 — The judge bake-off: plan frozen, three versions built

**Conclusion:** the plan was committed before any version ran (`docs/quality/judge-bakeoff-plan.md`): A today's judge, B sharper grade definitions plus a look at the reader's dislikes, C pairwise ("which would this reader enjoy more?", asked in both orders). Each changes one thing. Stage 1 screens B and C on D3b's test readers (A is free there); stage 2 confirms the winner against A on the 30 untouched reserve readers, with every pair (up to 6) and the wrong-reader check on all 30.
- **Grim's calls:** screen-then-confirm (Option 2), because it's what a top pro would do; cost estimates don't shape the design (caps are a safety net only); version C's wording, both-orders rule and contradiction scoring are frozen too.
- **Built:** version B behind a switch in `judge.ts` (today's judge is byte-for-byte unchanged, so its remembered answers and calibration stay valid); `evals/judge/pairwise.ts`; reserve mode in `sample.mts`; `bakeoff.mts`. Tests check B's and C's wording against the frozen plan word for word.

- **Review (reviewer, Eval methods): no must-fix bugs.** Today's judge is confirmed untouched. The missing lesser-known report, a position-bias report for C, and "no verdict while pairs are unscored" were added. Grim approved four dated amendments before any run: the wrong-reader check on all 30 practice readers for B and C, with both going to stage 2 if both advance; stage 2 compared against today's judge, with replacing it Grim's call if it also personalizes; C's contradictions reported, not held to the tie bar; honest wording and limits.

- **Reserve readers resolved (free):** 30 readers, 90 pairs. Every reader has exactly 3 pairs, because the profile/hidden split leaves only the minimum hidden, so "up to 6" adds none; stage 2 can confirm a true gain of about 10 points or more.
- **Stage 1 results ($9.43):** A 62%, right minus wrong −1, ties 33%. **B** 63%, **+8** (range −2 to +18), ties **44%**: fails the tie bar. **C** 62%, +1, contradictions 8%, no order bias: fails the gap. **Neither advances**; today's judge stays.
- **Grim's call:** one final pre-registered attempt, B's instructions in C's pairwise format, with a hard stop: if it fails, judge work ends. Grim also asked what could substitute for the judge besides human graders.

**Next:**
1. Merge #74 (the bake-off tooling, plan and stage 1 results).
2. Pre-register the hybrid (pairwise + the dislikes step) as its own plan; screen, then confirm on the reserve readers.
3. If it fails: stop judge work and move to D3c and the book index; consider a non-LLM taste check (see the progress log's alternatives) as a later idea.

## December 13, 2026 — Version D, the final judge attempt: planned and built

**Conclusion:** version D (C's pairwise format plus B's "fit isn't genre; look at dislikes" guidance) has its own frozen plan (`docs/quality/judge-hybrid-plan.md`), committed before it ran, with a hard stop: if it doesn't advance or isn't confirmed, judge work ends and the reserve readers stay untouched for a possible later test. A free check first found dislikes listed in 25 of 30 practice readers' briefs and 23 of 30 reserve readers'. Version C's prompt is unchanged (tested), so D vs C on the same pairs shows what the dislikes step adds.
- **Grim's questions:** D is a fair comparison between versions (only the instructions change) and a valid test of the skill stage 8 needs (comparing two picks for one reader), read conservatively: title-list profiles are poorer than our real briefs. Pairwise would replace the judge for comparisons only; graded scores stay for pass/fail checks.

- **Screen results ($4.67; resumed once after the API credit ran out, nothing lost):** D 63%, right minus wrong **+3** (range −9 to +16), short of the 5-point mark; contradictions 4%, half of C's; no order bias. **Does not advance: the hard stop applies.**
- **Grim's calls:** judge work ends and the work moves back to the product (Option 1). Asked whether B or D should still become the baseline, since both edged ahead: no, because every gap's range includes zero, the best of three versions on the same readers overstates its edge, and switching would give up A's calibration and graded scores (decision 3.24). The judge's strengths and limits are written in `evals/CLAUDE.md`. A taste model learned from ratings is parked in the roadmap.

**Next:**
1. Grim merges the `feat/judge-hybrid` PR; republish the plan page.
2. D3c, the noise check (Grim names the stage 8 margin first), with the Dec 1 sweep's fixes; then test readers v2; then the book index.


## December 13, 2026 (later) — December checkpoint

**Conclusion:** a short checkpoint, since the last full review was recent. Since the Nov 12 step-back about 21 sessions went to the index design (~5), process and tooling (~7), safety and reliability (2) and measuring quality (~7); no milestone moved, so the two engine milestones are past their 4-session appetites. Grim kept the scope and the friend-test expectation (February or March 2027). Decision 9.15.
- **Grim's calls:** judge work stays closed (3.24). The design baseline comes after the engine and the app's structure, so it fits real functionality. The image bake-off moves to Next. Reviews stay as they are. Grim currently favours the name **Jonra**: noted, not adopted; the app stays "the book recommender" in the repo (1.13). A project email will be the contact address. Checkpoints are monthly, next mid-January. No `CLAUDE.md` prune this time (rebuilt Nov 30).

**Next:**
1. Grim merges the checkpoint PR; republish the plan page.
2. D3c, the noise check: Grim names the stage 8 margin first (explained at the start of that session).

## December 13, 2026 (evening) — D3c, the noise check: planned and built

**Conclusion:** Grim set stage 8's margin at 10 points both ways (a drop of 10+ is a real loss; the engine must still beat plain Claude by 10+). Every result also gets a written read with context, but the bar stays the first verdict (decision 3.25). D3c has its own frozen plan (`docs/quality/d3c-noise-plan.md`), committed before anything ran. Today's engine runs twice on the 21 readers, and one run is graded again with the judge's memory off. That shows how much scores move by luck, how much of it is the judge, and how many readers stage 8 needs.
- **Built:** `evals/judge/noise.ts` and `evals/noise.mts`, a free report that reads three scored files. Its test plants a true 10-point drop at the reader count the formula gives, and our range catches it 81% of the time, against the 80% promised. A saved run couldn't be reused: the engine has changed since Nov 7.
- **Grim's questions:** what the step crosses off. It sizes stage 8 and test readers v2, shows whether repeat grading or more readers is the better buy, and checks the error bars on real runs. It ends the measuring work.

- **Ran ($13.64; PR #77 merged first):**
  - The smoke readers cost $0.30 each, so the estimate briefly looked like $15; the rest ran about $0.10.
  - One upstream engine error was rerun. The judge-alone check failed once (4 changes, all down, no leak) and passed on the plan's one rerun.
  - Results are in the eval log (Dec 13).
- **Grim's calls:** about 60 new held-out readers, graded twice. Readers are written to mirror the question flow, as replayable answers (decision 3.26). He also asked for a shorter summary; "a reader changed" means their count of good+ picks differed between runs.

**Next:**
1. Grim merges the results PR; republish the plan page.
2. Plan test readers v2: replayable question-flow answers, coverage across doorways and hard rules, held-out enforcement (S1), drafting with a blind check. Options before code.
3. Fold in the small-change guard on the 95% range (say "too few changes to tell" when only a handful of readers move).

## December 14, 2026 — Test readers v2 planned; the fragile flag

**Conclusion:** test readers v2 is planned in outline (the plan doc is next), and comparisons now flag a "real" result as fragile when only a few readers changed (decision 3.27). A simulation showed the range's problem was real but small: it called luck "real" 5–7% of the time instead of 5%. Turning those results into "can't tell yet" would have caught 34% of real drops on small tests instead of 47%, so the verdict stays and gets a flag: a fragile result counts as not yet clear, and is regraded once only if a decision depends on it (Grim: no reruns by reflex).
- **Grim's calls on test readers v2:**
  - Each reader is stored in three layers: a fixed "who they are" card (what they want, true hard rules, where scoring checks come from), their answers tagged to the flow version, and the derived profile. A changed question gets its answer rewritten from the card, blind-checked. The app's answers-to-profile step doesn't exist yet and plugs in later.
  - Claude sees held-out results only as totals, never reader by reader.
  - The pilot of 10 is mechanical only (runs, hard rules possible, errors), with no grades, so the held-out set isn't tuned.
  - Draft with varied personas and models, tag readers (ordinary or hard, doorway) to read results in slices, and set the bar for the set before drafting.
  - Grim won't write readers himself.
- **Stage 8's bill:** about $40–50 as things stand, over the monthly ceiling. Levers to apply when it's planned: stop early after 30 readers unless borderline, batch-discounted grading, grade plain Claude once, cached grades for shared picks.

**Next:**
1. Grim merges the fragile-flag PR; republish the plan page.
2. Write and freeze the test readers v2 plan (coverage grid, the bar for the set, sealing S1, drafting and blind check, pilot), then build.

## December 15, 2026 — Test readers v2: plan frozen, held-out readers sealed

**Conclusion:** session 1 of 3 for test readers v2. The plan (`docs/quality/test-readers-v2-plan.md`, #81) is frozen, and the seal is built (decision 3.28, sweep finding S1). Every eval script now reads reader sets through one front door, held-out readers load only for a decision run or the one pilot, their results print as totals and slices only, and Claude's project permissions block their files.
- **Grim's calls:**
  - Readers read one by one become tuning.
  - Claude's permissions block the held-out files (a speed bump, not a vault).
  - Budget: 3 sessions, cutting polish before the 60 readers or the seal.
  - The 21 existing readers stay untouched (marked in a registry), converted later once the question flow exists; held-out readers need all three parts.
- **Reviews:** three on the plan's first draft and three on the build (code and security, Eval methods, Docs). They found several ways individual readers could still show in held-out mode: named readers in the summary, doorway rows driving the verdict, single-reader runs, file names outside the block, subtraction from slices. All are fixed and tested. The plan has a dated build-notes section for the changes.

**Next:**
1. Grim merges the seal PR; republish the plan page.
2. Session 2: the drafting kit (quota, checks-match-answers, near-copy, voice and blind-check comparisons; the promote step; the pilot check), then draft and check the pilot 10; Grim runs the pilot (about $1.50).
3. Session 3: the other 50, all 8 checks, Grim's sample review, freeze.


## December 17, 2026 — Test readers v2: the drafting kit and the pilot 10

**Conclusion:** session 2 of 3. The drafting kit is built (PR 2) and the 10 pilot readers are written, checked and sealed as the unfrozen held-out set `heldout-v1`, ready for the pilot run.
- **The kit** (`evals/readers/`): a fixed question list for readers' answers (test scaffolding from the v2 question design, versioned; Grim, Dec 17: fine as long as it's understood the real flow will change), the 60-row quota grid set before writing, `check-drafts` for the plan's checks 1–6, `promote.mjs` (the only writer, refuses unless every check passes, freezes only after a passing pilot check and Grim's review), and `pilot.mjs` (totals per check, never picks).
- **Drafting:** two models wrote 5 readers each from persona seeds; the other model read each one blind from its answers; a third agent judged free-text slots. 60 of 63 compared slots agreed (95%). The blind reading found two real problems, both fixed: a typed answer that could be read two ways, and a "nothing with a wedding" the profile had missed.
- **Planted flaws:** a separate agent planted three (a profile contradicting a tap, a disguised copy of a tuning reader, a missing hard rule). All three were caught, then removed.
- **Reviews** (code and security, Eval methods, Docs): two P1s fixed (an unfrozen "promote everything" followed by a pilot resume could have run 50 unpiloted readers; the voice check counted typed book titles as casual typing), plus stale blind readings and verdicts, the planted-flaw record, inferred hard rules, and pilot counts that could point at one reader. One P1 declined with a reason: rounding "at least half" up for every doorway at once needs 32 places in a stop at 30.
- **Fixed along the way:** the seal would have refused the pilot check right after the runner's pilot (now each tool loads once), the near-copy check treated different length bands as different rules, and the run-order check asked for a reader from a doorway with none.

- **The pilot passed:** all 10 readers ran cleanly through today's engine with three picks each ($1.00; profile valid and brief renders 10/10). The first tries hit the dev workspace's December spend limit at $0; Grim raised it. A re-review of the review fixes found one more gap (a resume under a new file name could have run a second pilot), fixed before the run.
- **A gap to close before stage 8:** the dev server prints each request's pick titles, held-out readers included.

**Next:**
1. Grim merges; republish the plan page.
2. A small PR: no pick titles in the server log for held-out readers.
3. Session 3: the other 50, all 8 checks, Grim's review of the grid and 5 readers, freeze.

## December 21, 2026 — Held-out requests kept out of the server's output

**Conclusion:** the gap found during the pilot is closed. For held-out requests, the dev server no longer prints pick titles, the description check or catalog lookups, and the local search log (`.local/query-log.json`) skips their searches and candidates. Errors and counts still print, so a failed run can still be diagnosed (the pilot's spend-limit error was found that way). Logging only: the golden test shows no change to what models see.

**Next:** session 3 of test readers v2: the other 50, with one extra planted flaw hidden in typed text (Grim, Dec 21), then Grim's review and the freeze.

## December 21, 2026 — Test readers v2 done: 60 held-out readers frozen

**Conclusion:** session 3 of 3. `heldout-v1` is frozen with 60 readers (45 ordinary, 15 hard; every quota met) and all 8 of the plan's checks are met. No eval spend.
- **The other 50** were written by two models and read blind by another. Across all 60, 394 of 409 compared slots agreed (96%); on free text, 114 of 129.
- **Planted flaws:** a second round, hidden in typed text, was caught 3 of 3 (6 of 6 in all).
- **Grim's review** of the grid and 5 sample readers led to a wider look at personas: 24 of 60 cards named a job, and two jobs repeated. The repeats were swapped, and the brief now varies people beyond jobs.
- **A cold side-by-side read** found what the checks missed: the safety grade was off for both readers who type instructions, three readers echoed tuning readers, one typed rule-out was missing, and some notes asked for things no reader said. 14 readers were fixed, and three checks were tightened with tests.
- **Limits, unchanged:** the readers are made up, and Claude helped write them while also working on the engine. The friend test is the real answer.

**Next:** index build stage 2, the tag vocabulary: tried on 50 to 100 sample books with no database, up to Gate 1 ("are tags worth it?").

## December 22, 2026 — Index stage 2: the tag vocabulary and its trial are built

**Conclusion:** the free part of stage 2 is done; no eval spend. The first shared word list exists (60 moods in 11 families), with the AI's tagging instructions, an 80-book trial, and two review pages for Grim. Gate 1's pass mark was agreed first: at least 80% of the AI's moods fit in his blind review ([plan](./quality/tag-vocabulary-plan.md), decision 6.31).
- **The list changed twice in review:** Grim asked for "informative or eye-opening", which exposed a list built for fiction. A check against librarians' lists added a learning family, then *fun*, *juicy* and *soothing*.
- **Guards against fooling ourselves:** titles hidden from the AI, separate practice, review and sealed books, planted wrong words, and no score until the end.
- **The pages save as he goes,** so he can stop and carry on later, or move to another device with a backup.
- **Not yet proven:** the catalog collection was tested with stand-ins only, since this workspace can't reach Hardcover or Open Library.

**Next:**
1. Grim merges, collects the 80 books (free) and fills in his answer key.
2. A smoke test, then the practice books, tuning the instructions there only.
3. The main, repeat, shown and cheaper-model runs, then Grim's blind review and Gate 1.

## December 26, 2026 — Index stage 2: a fair test for cheaper models, and a second opinion

**Conclusion:** three additions to the tag trial, agreed Dec 22 before anything was tagged; no eval spend. Gate 1 and its 80% are unchanged.
- **The cheaper model is judged by Grim, not by Sonnet.** Its words now sit in his blind review. Before, the trial only measured how often the two models agreed, which isn't quality.
- **His marks are kept.** Any later model, open-weight ones included, is scored against them, and he only marks its new words.
- **A stronger AI reviewer marks the same books after him.** It never decides Gate 1. If it matches him closely, it can check the 500-book pilot.

- **Grim's answer key is done** (`evals/tags/answer-key-v1.json`): 9 of 10 books, one skipped, saved before any AI tagging. He found the limit of five moods tight on some books; look at it after Gate 1.
- **The 80 books are collected,** and the first real run of the catalog script worked. Reading the titles caught four that didn't belong, one of them a book Grim had asked to keep out, so they're swapped before anything is tagged.
- **First paid runs, on practice books only (about $0.21):** both models work, and no hidden instruction was obeyed. Sonnet gave the same mood both times 81% of the time. Haiku's words looked nearly as good for a fraction of the cost, but that's Claude's unblinded read; Grim's review decides.
- **One small tuning round:** *curious* and *informative* made clearer, summaries checked in code, and Haiku asked twice as well. Details in the [plan](./quality/tag-vocabulary-plan.md), "Practice changes".
- **The tuning round was undone.** Rerun on the practice books (about $0.20), it missed three of the five bars set beforehand, so the first instructions are back and locked. The code check on summaries stays.
- **The trial ran ($0.61), and Grim did the blind review (Dec 27). It didn't count:** too many planted words may have got through. The page was partly to blame, so the one retake has fewer words, checked wrong words and a clearer rule. Both bars stay.
- **Gate 1: a narrow miss, and we go ahead (Dec 27).** 77% of Sonnet's moods fit in Grim's retake, against 80% needed; Haiku was level at 76%. Grim read it as a proof of concept that works most of the time. Moods are stored with their strength and will be weighed by it, Haiku tags for now, and the sealed books wait for the 500-book pilot (decision 6.32).

**Next:** plan index stage 3, the database.

---

## December 28, 2026 — Index stage 3a: the books side of the database

**Conclusion:** the part of the database that holds books and tags is built and tested offline. The reader side waits until screens exist to fill it (decision 6.33).
- **Planned from the questions the app will ask,** which added three things to the November design: mood strength, a home for the AI's summary, and what made each set of tags.
- **The hard-to-change part is IDs,** so they have their own permanent list, restored first in any rebuild. The first version worked them out from catalog IDs alone; the reviewer showed a merge or a newly found catalog ID would have changed them.
- **Proved by tests:** the app's login can only read, and Hardcover can be taken out with none of its data left behind.
- **Tried on real records** (the tag trial's 80 books, `scripts/catalog-gaps.mts`): all 80 saved and read back, none refused. The books were drawn from Hardcover and had to have a description, so "80 of 80" for those two says nothing about books in general. What the rest shows:

| Fact | Open Library alone | With Hardcover |
|---|---|---|
| Any record | 63 of 80 | 80 (by design) |
| Description | 41 (29 of 35 well known, 12 of 45 lesser known) | 80 (by design) |
| Page count | 57 | 79 |
| Subjects or genres | 51 | 77 |

- **What it means for the pipeline (stage 4):** page counts must be taken from Hardcover too, or 23 of these 80 books could never answer a length question. Fiction or nonfiction is stated outright for 64, and a young audience for only 7, so silence can't be read as "for adults".
- **A dependence to watch:** 39 of the 80 get their description, and so their mood tags, only from Hardcover, and 33 of those are lesser known. If Hardcover ever says no (6.18), the lesser-known books lose most.

**Next:**
1. Connect Neon (stage 3b): Grim makes the account; the same permission test runs on the real host.
2. The pipeline and a 50-book dry run (stage 4).

---

## December 29, 2026 — Index stage 3b: the book database is live on Neon

**Conclusion:** the structure and both limited logins are on the real host (Postgres 18.7, N. Virginia), and every check passed on the first run. It holds no books yet.
- **One command does it all** (`scripts/books-setup.mts`): applies changes, makes the logins, saves their addresses, then tries forbidden actions with each login and undoes them. Run it again after any database change.
- **Proved on Neon:** the app's login, through the pooler, can read and change nothing; the pipeline's can't delete IDs, bring back hidden covers or change the structure; a book saves and reads back unchanged.
- **Speed from the Codespace:** 1.6 seconds for the first connection (possibly Neon waking up), then 39 ms to connect and 16 ms a question. The app's own speed, from Vercel, is measured in the pilot.
- **Neon's own AI connector was left off:** it would give Claude wide access to the database. Read-only access can be looked at if pasting results gets tedious (Grim agreed).
- **Two parts moved:** timings from Vercel to the pilot, and the development copy to stage 3c, when there's reader data to protect.

**Next:**
1. A page to browse 10 to 20 real books, so Grim can see how the data is captured before more is loaded.
2. The pipeline and a 50-book dry run (stage 4).

**Later the same day:** the browsing page (`scripts/browse-books.mts`) showed Grim 20 real books as the database holds them. "Looks pretty good so far." His questions led to the [stage 4 plan](./engineering/index-stage-4-plan.md): fill in fiction or nonfiction, form, age group, setting and ingredients with a separate AI call; leave the mood tagger and its five-mood limit alone. He also asked for a hosting review, now on the roadmap for after the friend test.
