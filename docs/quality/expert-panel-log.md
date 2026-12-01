# Expert panel log

> **Status:** Living · Each expert's track record, one row per review (decision 11.12). It's how the panel earns its place: an expert that keeps finding nothing gets trimmed or dropped, and one that keeps finding the same kind of issue gets that turned into an automatic check. See [`.claude/reviewers/README.md`](../../.claude/reviewers/README.md).

| Date | PR or sweep | Expert (version) | Verdict | Findings kept (level) | Dropped below 80 | Real bug? | Notes |
|---|---|---|---|---|---|---|---|
| Nov 29, 2026 | #55 | Reliability (before the panel; ad hoc) | Merge with tweaks | 1 (P1: Anthropic's `retry-after` and `x-should-retry` ignored; a spend-cap 429 retried) | 0 | Yes | Fixed in #55 with 6 tests. Led to the panel. |
| Nov 29, 2026 | #56 | Supply chain (before the panel; ad hoc) | Merge as-is | 0; 2 notes (a 4-day-old `ignore` release with no provenance; doc wording) | 0 | No | The doc wording was fixed in #56. |
| Nov 29, 2026 | #57 | Supply chain (v1) | Merge with tweaks | 4 (all P3: an unneeded install step in the audit job; npm-outage false alarms; an outdated link; missing checklist items) | 0 | No | All fixed in #57; the expert's own file moved to v2. |
| Nov 30, 2026 | #60 | Docs and knowledge (v1) | Merge with tweaks | 9 (2 × P2: the golden test cited as enforcing two rules it only detects; the "title, author and subjects only" rule dropped. 7 × P3: search-turn count; status in the root file; settings not all in `.env.example`; the expert vs the cap of 3; PR template and `code-review.md` not updated; no-SDK and `bookMatch` lines lost; trace rule without a decision) | 0 | No | First run, as #60's one-time fidelity review. All 67 cited decisions exist. All 9 fixed in #60. |
