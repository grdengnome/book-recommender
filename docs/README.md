# Docs

> **Status:** Living · The map of every doc in this repo. Last updated Dec 26, 2026.

Each doc starts with a status line:
- **Living:** current and kept up to date.
- **Reference:** accurate for what it covers, but partly superseded or historical; check the linked current doc.
- **Archived:** kept for history only.
- **Frozen:** rules fixed before the data was seen (a pre-registered test plan); changed only by dated sections, never rewritten.

## Start here
| Doc | What it's for | Status |
|---|---|---|
| [Plan](./plan.md) | One page: where the project is and what's next (Now / Next / Later, milestones) | Living |
| [v0 scope](./product/v0-scope.md) | What the first preview includes, and what it doesn't | Living |
| [Decisions](./decisions.md) | Every product and architecture decision, and the paths rejected | Living |
| [Architecture](./engineering/architecture.md) | How the engine works today, and where it's heading | Living |
| [Progress log](./progress-log.md) | One entry per session; the newest entry says what's next | Living |

## Product
| Doc | What it's for | Status |
|---|---|---|
| [v0 scope](./product/v0-scope.md) | The agreed v0: a polished Discover preview on a private link | Living |
| [Roadmap and backlog](./product/roadmap-and-backlog.md) | The full vision and every idea, sorted by area and phase | Living |
| [Question flow principles](./product/question-flow/principles.md) | The rules every question follows | Living |
| [Question flow v2 design](./product/question-flow/v2-design.md) | Taste profile, next-question rule, question formats | Living |
| [Taste profile](./product/question-flow/taste-profile.md) | Exactly what the question flow hands the engine: slots, firmness, the reader brief | Living |
| [Spec](./product/spec.md) | Product spec; engine sections current, question flow superseded | Reference |
| [Question bank](./product/question-flow/question-bank.md) | The original question wording and pools | Reference |

## Design
| Doc | What it's for | Status |
|---|---|---|
| [Design system](./design/design-system.md) | Shared structure, the five themes, motion, the reveal book, the detail screen | Living |
| [Art direction](./design/art-direction.md) | Illustration principles, rendering style, what's approved | Living |
| [Prototypes](../prototypes/) | Tappable design prototypes: themes, motion, reveal, loading | Reference |

## Engineering
| Doc | What it's for | Status |
|---|---|---|
| [Architecture](./engineering/architecture.md) | The engine pipeline today and the target structure | Living |
| [Contracts and adapters](./engineering/contracts-and-adapters.md) | How every part stays swappable, and when not to bother | Living |
| [Code review](./engineering/code-review.md) | How code gets reviewed: the layers, the reviewer, triage, proving fixes | Living |
| [Expert panel](../.claude/reviewers/README.md) | The specialist reviewers, routing, urgency levels (P0–P3), cadence and how experts improve | Living |
| [Dependencies](./engineering/dependencies.md) | How dependency updates arrive, and the upgrades we're deliberately holding back | Living |
| [Repo guide](./engineering/repo-guide.md) | How the repo is organized, its rules, how to write the logs, and the restructure history | Living |
| [Book index design](./engineering/book-index-design.md) | Our own book database: records, sources, tags, reader data, storage, covers, engine use and the starter set (all 7 parts agreed) | Draft |
| [`engineering/index-stage-4-plan.md`](./engineering/index-stage-4-plan.md) | How books get loaded into the index: the steps, the new facts, the 50-book dry run and the 500-book pilot |
| [Legal and IP register](./legal/register.md) | Every legal and IP item: risks, current rules, fallbacks, lawyer questions (covers first) | Living |

## Quality
| Doc | What it's for | Status |
|---|---|---|
| [Eval set](./quality/eval-set.md) | The 6-dimension rubric and the test cases | Living |
| [Readiness bar](./quality/readiness-bar.md) | The pass marks for a wider rollout, written before any results | Living |
| [Eval strategy](./quality/eval-strategy.md) | How every part of the product gets measured and hill-climbed | Living |
| [Escaped-bug log](./quality/escaped-bugs.md) | Bugs found after merge that review missed; how the reviewer is measured | Living |
| [Expert panel log](./quality/expert-panel-log.md) | Each expert's track record, one row per review | Living |
| [Baseline review, Nov 2026](./quality/baseline-review-2026-11.md) | The first review of existing code: findings and their status | Living until closed |
| [Expert sweep, Dec 2026](./quality/sweep-2026-12.md) | The first full-app expert sweep: 29 findings, their urgency, destination, and Grim's decisions | Living until closed |
| [Tag vocabulary plan](./quality/tag-vocabulary-plan.md) | Index stage 2: the word list, the 80-book trial and Gate 1's pass mark; written before any book was tagged | Frozen |
| [Test readers v2 plan](./quality/test-readers-v2-plan.md) | How the ~60 held-out readers for stage 8 are made, checked and sealed; written before any reader | Frozen |
| [D3c plan](./quality/d3c-noise-plan.md) | The noise check: today's engine run twice, to size stage 8; written before it was run | Frozen |
| [Judge hybrid plan](./quality/judge-hybrid-plan.md) | Version D (pairwise plus the dislikes step), the final judge attempt, with a hard stop; written before it was run. Did not advance (Dec 13) | Frozen |
| [Judge bake-off plan](./quality/judge-bakeoff-plan.md) | Three versions of the judge, screened then confirmed on fresh readers, written before any was run | Frozen |
| [D3b plan](./quality/d3b-real-reader-plan.md) | The real-reader check on the judge, written before the data was opened | Frozen |
| [Eval log](./quality/eval-log.md) | Findings from each eval run | Living |
| [Results history](./quality/results-history.md) | Raw outputs from early eval runs | Reference |

## Next to the code
Docs that live beside what they describe, so the PR that changes the code changes them too.

| Doc | What it's for | Status |
|---|---|---|
| [`CLAUDE.md`](../CLAUDE.md) | Read at the start of every session: principles, the rules the code enforces, temporary guardrails, where things live | Living |
| [`lib/engine/CLAUDE.md`](../lib/engine/CLAUDE.md) | The recommendation pipeline, stage by stage | Living |
| [`lib/ai/CLAUDE.md`](../lib/ai/CLAUDE.md) | The AI gateway and model slots | Living |
| [`evals/CLAUDE.md`](../evals/CLAUDE.md) | Eval principles and spending rules | Living |
| [`evals/README.md`](../evals/README.md) | How to run and score evals, and every eval setting | Living |
| [`evals/drafts/README.md`](../evals/drafts/README.md) | Where new held-out readers are drafted and checked before they're sealed (3.28) | Living |
| [`evals/readers/drafting-brief.md`](../evals/readers/drafting-brief.md) | The brief the drafting agents follow when writing held-out readers | Living |
| [`tests/README.md`](../tests/README.md) | What each automatic test protects | Living |
| [`scripts/README.md`](../scripts/README.md) | Maintenance tools | Living |
| [`experiments/README.md`](../experiments/README.md) | One-off investigations and the evidence behind decisions | Reference |
| [Reviewer](../.claude/commands/review-pr.md) | The code reviewer: process, checklist, output format | Living |

## Research
| Doc | What it's for | Status |
|---|---|---|
| [Question core audit](./research/question-core-audit-2026-10-22.md) | Real-request audit and ablation test behind decision 2.20 | Reference |

## Archive
| Doc | What it's for | Status |
|---|---|---|
| [Idea capture](./archive/capture-doc.md) | The original July idea capture | Archived |
| [Checkpoint](./archive/checkpoint.md) | July question-architecture checkpoint | Archived |
