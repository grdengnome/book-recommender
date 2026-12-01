# Repo guide

> **Status:** Living · Structure approved Oct 29, 2026 ([decision 14.2](../decisions.md)). The repo is moving to this layout in a series of small pull requests; this page shows the target and what's done. Last updated Nov 1, 2026.

## How the repo is organized
**Feature folders for the app, shared folders for the infrastructure.** Each part of the product (Discover, Feedback, Collection, You…) keeps its screens, logic and tests together. The engine, AI gateway, contracts, storage, security and themes are shared: they exist once, and every feature uses the same copy.

```
README.md                 Front door
CLAUDE.md                 Rules for AI coding sessions
.env.example              Every setting name with a one-line purpose, no values
.github/workflows/        Automatic checks on every pull request (type check, lint, tests)
.local/                   Local logs and debug traces (gitignored, never committed)

app/                      Next.js routes only: tiny files that render a feature
features/                 One folder per part of the product
  discover/               question-flow/ loading/ reveal/ detail/ try-again/ server/
  feedback/               Thumbs up/down per pick, "send feedback"
  collection/  you/       "Coming soon" now; built later
  privacy/                Privacy note
ui/                       Truly shared UI: tab bar, buttons, layout shell
themes/                   cafe/ mystery/ fantasy/ superhero/ scifi/ (one Theme contract)
lib/                      Shared infrastructure, no screens
  contracts/              The plug shapes for every swappable part
  config/                 Feature flags and active adapters
  engine/                 The recommendation pipeline: recommend.ts + sources/ pool/ picks/ cards/ verify/
  questions/              Question chooser, taste profile, question bank as data
  ai/                     AI gateway and slot settings (which model does which job)
  covers/ store/ security/ trace/
evals/                    One runner (run.mjs) and case sets as data (cases/)
tests/                    Cross-cutting automatic checks (contract tests, grounding, trace)
scripts/                  Maintenance tools
experiments/              One-off investigations and their evidence (was scratchpad/)
prototypes/               Design prototypes (was docs/mockups/)
docs/                     See docs/README.md
```

## Two rules that keep it clean
1. **A piece lives inside its feature until a second feature needs it;** then it moves to `ui/`, `themes/` or `lib/`.
2. **Features never import from each other.** They talk only through `lib/contracts` and shared code, so one feature's changes can't break another.

Plus the swappability rule: app code never calls an outside service directly; it goes through a contract ([contracts and adapters](./contracts-and-adapters.md)), within the YAGNI guardrail.

## Restructure progress
| PR | What | Status |
|---|---|---|
| 1 | Docs restructure: docs by audience, docs map, status lines, archive, Project docs brought in | Done (#11) |
| 2 | Rewrite README and CLAUDE.md for today's product and rules | Done (#12) |
| 3 | Hygiene and automatic checks: `.env.example`, live logs out of the repo, `scratchpad/` split into `experiments/`, `evals/`, `scripts/`; `docs/mockups/` → `prototypes/`; first tests; GitHub Actions | Done (#13) |
| 4a | AI gateway: one front door for every model call, `lib/ai/slots.ts` settings sheet, per-job override settings; golden-request test proves behaviour unchanged | Done (#14) |
| 4b | Engine moves into `lib/engine/`, one folder per stage (`sources/`, `pool/`, `picks/`, `cards/`, `verify/`) plus `recommend.ts`; `route.ts` becomes a 26-line front door; one eval runner with case sets as data | Done |
| 5 | App skeleton: `features/`, `ui/`, `themes/`, `lib/config/`, "coming soon" tabs, privacy page | Next |
| 6 | Store and trust basics: data store, feedback, rate limit, input guard | Planned |

## Other repo decisions (Oct 29)
- **Name:** stays `book-recommender` until the Squirmly name and handles are claimed; then renamed (GitHub redirects old links).
- **Licence:** none for now, so all rights are reserved by default.
- **Prototypes:** kept in the repo for design history.
- **Never commit:** API keys, cover images, debug traces or real readers' answers.

## Writing the logs

Moved here from `CLAUDE.md` on Nov 30, 2026 (decision 11.15).

**Progress log** (`docs/progress-log.md`): one entry per session, written at session close. Check that `docs/plan.md` is current at the same time.
- Lead with the conclusion or decision, not the investigation narrative.
- Compress methodology to one line ("tested X via Y, found Z"). One example, not several.
- Skip context that's already in the previous entry.
- End with a numbered "Next" list.
- Target: skimmable in under a minute. Detail lives in experiments, eval results or the eval log.
- The container clock runs UTC, and evening US Eastern sessions can roll past midnight. Confirm the local date before dating an entry.

**Decision log** (`docs/decisions.md`): every product and architecture decision, and every rejected approach.
- When a session makes a product or architecture decision, or deliberately rejects an approach, add an entry under the matching section (or a new section if none fits).
- Format: `### N.N Title`, then a **Decision:** line and a **Why:** line, ending with a link to the progress-log or eval-log entry with the full detail.
- When a new decision replaces an old one, write "Supersedes N.N" in the new entry and mark the old one: add "(superseded)" to its title, or a line starting `**Superseded** on <date> by N.N`. `tests/claude-md.test.mts` reads that marker, and fails if a "Supersedes" has no matching mark.
- Routine bug fixes don't get entries.
- Update the date in the italic scope line under the title whenever entries are added.
- Resolved items in section 12 ("Open questions") become entries in the matching section and are removed from the list.
