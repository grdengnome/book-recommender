# Baseline code review, November 2026

> **Status:** Living until every finding is closed · The first independent review of existing code (decision 11.11), run Nov 23, 2026 with `.claude/commands/review-pr.md` in baseline mode.

**Scope:** `lib/ai/`, `lib/contracts/`, `lib/engine/profile/`, `app/api/recommend/route.ts`, `evals/run.mjs`, `evals/judge/`. These are the parts the book index build changes first, plus the reader-facing front door.

**Method:** four independent agents (project rules, two separate bug readers, security), then a separate validating agent per finding. Only findings at 80%+ confidence were kept. **Result:** 12 candidates, 11 confirmed, 1 dropped. The security pass found no vulnerabilities.

## Must fix

| # | Finding | Confidence | Fix |
|---|---|---|---|
| 1 | A dropped connection mid-answer crashed the request: a non-JSON 500 instead of the clean error body, no retry, and eval runs stopped with a misleading "couldn't reach the dev server" | 90 | ✅ Fixed in #55 (merged Nov 29; decision 6.29) |
| 2 | Streamed model calls had no time limit, so a stall could hang until Vercel's 300s cutoff | 92 | ✅ Fixed in #55 (merged Nov 29; decision 6.29) |
| 3 | The legacy `tasteDescription` paragraph had no length cap and wasn't quoted as data; `evalTag` was unbounded | 95 | ✅ Fixed in #65 |
| 4 | Two profile lists (`loved[].hooked`, `style`) had no size cap and allowed duplicates; the route had no body size limit | 90 | ✅ Fixed in #65 |
| 5 | The readiness verdict could say READY when a catalog lookup error hid fake or wrong picks | 95 | ✅ Fixed in PR D1 (#NUM) |
| 6 | A failed description fetch was cached as "found, no description" | 92 | ✅ Fixed in PR D1 (#NUM) |

## Suggestions

| # | Finding | Confidence | Plan |
|---|---|---|---|
| 7 | Judge verdict matching can match an empty item or reuse a verdict (dormant today; likely with the ~50 new test readers) | 85 | ✅ Fixed in PR D1 (#NUM) |
| 8 | Any hard rule mentioning "pages" is treated as the length rule by the judge (dormant) | 85 | ✅ Fixed in PR D1 (#NUM) |
| 9 | A Hardcover outage counts as a fake book in scoring (fails safe: false alarms only) | 85 | Later |
| 10 | Debug-trace lookup misses tags with dots or spaces (dormant) | 85 | ✅ Fixed in PR D1 (#NUM) |
| 11 | The scorecard prints "X of picks" where it should use the looked-up count (display only) | 85 | ✅ Fixed in PR D1 (#NUM) |

**Dropped:** misleading advice in `evals/run.mjs` when a case fails with a 400 (confidence 70; the real error is still printed).

**Also found while fixing #2 (PR B):** the Hardcover pool fetch had no time limit either, and neither did the tag-mapping call. Both now stop at the engine's existing 5-second Hardcover deadline, on one shared clock.

**PR B's own review** (full mode with a security pass) confirmed 5 issues, all fixed in that PR:
- the drop test delivered nothing before failing, so it couldn't catch the bug it named
- picks from a failed try kept running and paying for cards
- the new Hardcover limit ran on its own clock and logged one timeout twice
- the docs overstated the time budget
- a test comment gave the wrong reason

Each fix was proven by breaking it on purpose and watching its test fail.
