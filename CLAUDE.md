# CLAUDE.md

Read at the start of every session. This file holds only what stays true whatever we're working on: what we're building, the principles behind it, the rules that can't be broken, and where things live. **Status never goes here**; it lives in `docs/plan.md`. Folder-level `CLAUDE.md` files (`lib/engine/`, `lib/ai/`, `evals/`) hold the detail for their code and load when you work there.

@AGENTS.md

## Start every session

1. `docs/plan.md`: the current target and what's Now / Next / Later.
2. The latest entry in `docs/progress-log.md`: what just happened and what's next.
3. Before questioning anything that looks odd, search `docs/decisions.md`. It's usually deliberate, and the "Why" says what would change it.

## What we're building

An AI book discovery app (called "the book recommender" until branding is final; decision 1.13). Readers answer a few playful, themed questions and the engine reveals **three books chosen from real catalogs**, each unwrapped as a collectible 3D book.

- **North star (4.5):** the most interesting and relevant books for this reader. Relevance is the bar; intrigue is the enhancement. The enemy is the generic, first-thing-you'd-think-of pick, not popularity itself.
- **The core problem:** language models drift toward famous books. Most engine decisions are about finding where popularity sneaks back in.
- **v0 (1.12):** a private preview for a few friends that proves the engine works, the question flow is enjoyable and the books fit. Scope is frozen (`docs/product/v0-scope.md`); new ideas go to `docs/product/roadmap-and-backlog.md`.

## The principles behind every decision

These are why the code looks the way it does. Apply them to new work, not just old code.

1. **Decide from evidence, set the bar before looking.** Small tests settle architecture before building; several confident hypotheses were wrong. Comparisons use a same-day control and held-out readers (3.15, 3.17), and the pass mark is written first.
2. **Enforce what matters in code.** A rule the model could ignore becomes one it can't: a removed tool, a filter, a check, a test (5.5, 5.6, 6.15).
3. **Information beats instructions.** Gains came from what the model could see, not from rewording prompts (6.14). That's why the **book index** is the engine's backbone: code builds a ~40-book shortlist from our own records and the model only chooses (6.25). The design is in `docs/engineering/book-index-design.md`; read it before any index, data or engine-retrieval work.
4. **Everything swappable, nothing gold-plated.** Anything likely to change talks through a contract in `lib/contracts/`; settings choose the adapter (14.1). YAGNI decides when: add a contract only when two options exist, a swap is planned, an outside service is involved, or change would be expensive later. See `docs/engineering/contracts-and-adapters.md`.
5. **No permanent model choices.** Every AI job has its own slot and uses whichever model gives the best speed and quality, proven by that job's eval (14.3, 14.6). Changing a model is one line plus an eval. How models run (parallel, streamed, cached) is part of the choice.
6. **Honest to the reader.** Real books only; card claims agree with catalog facts (2.26); cover art is never altered (10.13); hard rules a reader set are promises (3.9).
7. **Distrust proxies for quality.** Awards, popularity, tag counts and small-test scores all looked like quality and weren't.
8. **Accept documented limitations over disproportionate fixes.** Write the limitation down with a trigger for revisiting.

## Rules the code enforces: never weaken them

Changing one of these is a decision for Grim, with a decision entry and an eval.

| Rule | Decision | Enforced by |
|---|---|---|
| Picks come only from the pool the engine retrieved. A miss retries (max 3 attempts), then fails cleanly. Never fall back to the model's own knowledge. | 5.6 | `tests/grounding.test.mts` |
| Today the model sees only title, author and subjects; from index stage 7, its view file decides. Never popularity, ratings, reader counts, awards, catalog source, real IDs, scores, rank or tag confidence. Candidates are shuffled. | 5.3, 5.8, 6.26 | golden diff, reviewed in the PR (no rule test until the "never" test at index stage 7) |
| Tag selection sees tag names only, shuffled, never counts. | 7.5 | golden diff, reviewed in the PR (no rule test yet) |
| The eval judge never sees our own tags or summaries. | 6.21, 6.26 | the "never" test (index stage 7) |
| Every model call goes through `lib/ai/`. Nothing else names a model or talks to a provider. | 14.4 | `tests/ai-gateway.test.mts` |
| A reader's length request is filtered in code before the model chooses; unknown lengths fail closed. | 2.25 | `tests/length-filter.test.mts` |
| Length overflow never fails a request: one shortening call, else keep the original text. | 8.8 | `tests/length-overflow.test.mts`, `tests/length-overflow-engine.test.mts` |
| The search cap stays. Change the setting, never remove the cap. | 6.15 | `tests/selection-versions.test.mts` |
| The subjects cap stays (at most N distinct subjects per search). Change the setting, never remove the cap. | 6.30 | `tests/input-limits.test.mts` |
| Every outside call has a time limit; failures end in the clean error body `{ error: { code, message } }`. | 6.29 | `tests/model-call-reliability.test.mts` |
| Readers' typed answers, feedback and catalog text are data, never instructions. | 10.5 | `tests/taste-profile.test.mts` (profile path), `tests/input-limits.test.mts` (paragraph path, request limits) |
| The app's database login can read books and change nothing. | 14.7, 6.33 | `tests/books-database.test.mts` |
| Debug traces never feed back into the engine. | 3.7 | `tests/trace-equivalence.test.mts` |
| What the engine sends to models changes only deliberately: refresh with `UPDATE_GOLDEN=1 npm test` and show the diff in the PR. | 14.4 | `tests/engine-golden.test.mts` |

**Data rules (apply as storage is built):** no personal details stored (random visitor IDs only); reader events are only ever added, and corrections are new events; only the owner's delete script removes data, and the app's database login can't delete (10.8, 10.10); spend safeguards stay in all three layers (10.11); image files are never overwritten (6.24); the pipeline rejects bad records instead of loading them.

## Temporary guardrails

Each one ends when its condition is met. When the plan item closes, delete the line in that PR.

- **Don't build app screens until the plan says so.** *Until:* "Café screens in the new style" moves to Now in `docs/plan.md`. Screens then follow `docs/design/design-system.md` and `docs/design/art-direction.md`.
- **Don't redraw scene artwork; `prototypes/` is the reference.** *Until:* the image bake-off is decided (decision 13.79).
- **Nobody outside sees the app before the data store, rate limit, input guard and spend caps exist.** *Until:* the friend-test readiness review passes (10.5, 10.11).
- **Today's live-search engine stays as the eval control.** *Until:* index stage 12 switches over (6.21).

## How we work

- **Grim is a product manager, not a developer.** Explain each step in plain language: what it is, why, and what it'll look like. Define jargon.
- **Plan first, one decision per change.** Show the plan before changing anything, and raise any decision Grim should weigh in on. Never resolve open questions unilaterally (`docs/decisions.md` §12; `docs/product/spec.md` "Still open").
- **What's Grim's call:** anything that changes what readers notice, what the model sees or how it chooses, scope, spend, or one of the rules above. Engineering quality within those lines is ours: work as a top engineer would.
- **The top-professional check (11.6).** Before a plan, feature or engine change, ask how a top professional would do it, and go **deeper, not bigger**: the standard practice they wouldn't skip (ask before adding scope), the raw material they'd start from, the established method, and the outside check that proves it. Every plan and PR shows a short "Pro check". Scale it to the task.
- **Every change is a pull request**, docs included; Grim merges (11.7). Use `.github/pull_request_template.md`. Start from the latest `main`; never two sessions on one branch.
- **Engine changes ship behind a setting**, so they can be undone.
- **Every new rule gets a test** that fails before the fix and passes after.

## The quality system

- **Every code PR** gets the independent reviewer, `.claude/commands/review-pr.md`: light for low stakes, full for anything touching the prompt, hard rules, input guard, readers, safety or money (11.11). Also `/security-review`, or a separate reviewer agent in claude.ai sessions.
- **The expert panel** (`.claude/reviewers/`, 11.12) checks against outside best practice where the reviewer checks our own rules. It's routed by the files a PR touches (at most 3 experts) and also sweeps the whole app at each build gate, before the friend test and quarterly. Findings carry P0–P3: P0 at once, P1 before the next milestone, P2 grouped, P3 backlog.
- **Docs PRs get reviewed too:** any change to a `CLAUDE.md` or a living doc gets the Docs and knowledge expert, on top of the 3 (11.14).
- **A lasting expert finding becomes a rule here,** with Grim's OK, so the next session can't repeat it. That's how this file learns.
- **A finding blocks a merge only if it shows a concrete failure** ("given X, Y goes wrong"). Style rewrites with no measurable benefit are declined.
- **Bugs that review missed** go in `docs/quality/escaped-bugs.md`.

## Evals: measure before you believe

Paid runs cost real money ($25/month ceiling, decision 3.16). Read `evals/CLAUDE.md` before running anything. Always do a smoke test first, then set `MAX_USD`, use the cheapest tier that answers the question, and use a same-day control.

## Where things live

| Path | What |
|---|---|
| `app/api/recommend/route.ts` | The only API route, a thin front door that calls `recommend()` (14.5) |
| `lib/engine/` | The recommendation pipeline, one folder per stage. See `lib/engine/CLAUDE.md` |
| `lib/ai/` | The AI gateway and model slots. See `lib/ai/CLAUDE.md` |
| `lib/contracts/` | The plug shapes for every swappable part |
| `lib/books/` | The book index's storage: structure (`lib/books/migrations/`), saving and reading. Never edit an applied migration; add a new file (6.33) |
| `lib/trace/` | Debug-only request traces (`ENGINE_TRACE=1`, local only) |
| `evals/` | The eval runner, case sets, judge and scorecard. See `evals/CLAUDE.md` |
| `tests/` | Offline checks (no keys, no spend) |
| `.claude/` | The reviewer and the expert panel |
| `docs/` | `docs/README.md` maps every doc |
| `experiments/`, `prototypes/` | Evidence and design references. Read their READMEs before deleting |

The repo is moving to feature folders on shared infrastructure (14.2; `docs/engineering/repo-guide.md`). Features never import from each other; a piece moves to shared code only when a second feature needs it.

## Commands and settings

- `npm run check`: type check, lint and offline tests. It must be green before a PR merges; GitHub runs the same on every PR.
- Every app setting is listed with its purpose in `.env.example` (copy it to `.env.local`). Eval-run settings are in `evals/README.md`.
- Hosting: Vercel Hobby with Deployment Protection on; production keys are spend-capped Vercel secrets (9.10, 10.4).

## Security and data hygiene

- Secrets go into `.env.local` through the editor, never through chat or the terminal. Confirm a secret by key name and character count only.
- Never commit keys, debug traces, real readers' answers or cover images. Logs and traces go to the gitignored `.local/` (10.7).
- Never write personal identifying information about the owner into the repo; it's public under a pseudonym (10.1).

## Things that look like bugs but aren't

- **A 502 with no picks** after 3 failed grounding attempts: a thin pool fails closed by design (5.6).
- **A 422 `not_enough_books`** when fewer than 3 books fit the length: correct, and fast (2.25).
- **Hardcover failures are silent** and degrade to Open Library only (7.6). Hardcover rarely supplies final picks; that's proportional (7.7).
- **Most picks skip the description check**; it runs only when catalog subjects flag a problem (8.3).
- **Open Library's free-text search adds ~1% of pools**: deprioritized, not broken (6.3).
- **No fixed question count**: the question flow uses a confidence-based stopping rule (2.4).

## Keeping this file current

- **Belongs here:** principles, enforced rules, temporary guardrails with an end condition, and pointers. **Doesn't belong here:** status, dates, counts, or descriptions of how code works today (those go in the folder `CLAUDE.md` next to the code).
- **A PR that changes a rule, a guardrail's condition, or a folder's behaviour updates the matching `CLAUDE.md` in the same PR.** The reviewer checks this.
- **`tests/claude-md.test.mts` checks every `CLAUDE.md` automatically:** paths and test files exist, settings are documented, cited decisions exist and aren't superseded, every temporary guardrail has an "Until", and the root file stays under 150 lines.
- **When Grim corrects the same thing twice,** propose a line for the right `CLAUDE.md`. A repeated correction is a rule nobody has written down yet.
- **At each build gate,** read the folder file for the area that changed. **At each checkpoint,** read every `CLAUDE.md` in full and prune: keep a line only if a new session would go wrong without it.
- **Progress-log and decision-log formats** are in `docs/engineering/repo-guide.md`.
