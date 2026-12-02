# Book Recommender plan

> **Updated:** Dec 1, 2026 · **Next checkpoint:** early December 2026 (includes a full read-through of every `CLAUDE.md`; the first quarterly drift sweep ran with the Dec 1 sweep)
> The one-page view of where the project is and what's next. Detail lives elsewhere: [progress log](./progress-log.md) (what happened) · [decisions](./decisions.md) (why) · [roadmap](./product/roadmap-and-backlog.md) (ideas) · [v0 scope](./product/v0-scope.md) (the full v0 list).

## 🎯 Current target: v0
A private preview for a few friends that proves three things: **the engine works, the question flow is enjoyable, and the books fit.**

**Waiting on Grim:** Recraft and fal accounts (for the bake-off) · decide on the app name ("the book recommender" until branding is final)

## Now / Next / Later

| Now (max 3) | Next | Later |
|---|---|---|
| Book index build (design done Nov 23; review tooling done; PR B merged Nov 29; next: a docs cleanup, PRs C and D, then test readers v2 with held-out enforcement; PR E and the reliability PR before the friend test) | Starter index in the engine | Friend test, then fixes |
| Eval cost fixes and a bigger reader set | Café screens in the new style | More themes (up to 5) |
| Image bake-off (style, then tool) | Feedback, retry paths, coming-soon doorways · live monitoring (including an alert when the Anthropic spend cap is hit) and a smoke test on previews (proposed; build together, before the friend test) | |

## Quality system (decision 11.12)

Every code PR gets our rules reviewer plus the experts its files call for (`.claude/reviewers/`). Findings are fixed by urgency: P0 at once, P1 before the next milestone, P2 grouped, P3 backlog.

| Now | Next | Later |
|---|---|---|
| Fix the Dec 1 sweep's findings by urgency ([register](./quality/sweep-2026-12.md)): a docs cleanup next; others folded into PRs C and D, stage 1, PR E (catalog text as data) and the reliability PR | Sweep at each build gate | Readiness review with a threat model before the friend test · quarterly drift sweep at each checkpoint (the first ran with the Dec 1 sweep) |

## Milestones

| Milestone | Appetite | Status |
|---|---|---|
| Engine at the v0 bar | 4 sessions | 🟡 Figuring out |
| Database and starter book index | 4 sessions | 🟡 Figuring out |
| Design baseline (bake-off, art direction, key screens, book study) | 6 sessions | ⚪ Not started |
| App skeleton and trust basics | 3 sessions | ⚪ Not started |
| Café path end to end | 6 sessions | ⚪ Not started |
| Friend test (3–4 readers) | 2 sessions | ⚪ Not started |

Status: ⚪ Not started · 🟡 Figuring out · 🔵 Executing · 🟢 Done. Appetite is the time a milestone is worth, set in advance; if it runs over, we cut scope or decide again.

## Out of scope for v0
Sign-in · shelf, collection and ranking · trained style model · advanced motion · logo, mascot and per-theme typography · design-system lock · app store.

## Budget and top risks
- **Budget:** evals capped at $25 a month; a smoke test before every paid run.
- **Risks:** an unnoticed spend-cap or service outage once readers arrive (covered by live monitoring) · engine speed (about 35s today; tracked, not gated, until targets are set from a trace and the index pilot, decisions 6.27 and 3.18) · the bake-off running long · scope creep.

## Shipped
- **Dec 1:** expert sweep of the whole app (8 experts, 29 findings confirmed, no P0s) · Dependabot #59
- **Nov 30:** `CLAUDE.md` split into a durable root file and folder files, with a test that keeps them true · a docs expert joins the panel
- **Nov 29:** model calls recover from drops and stalls (PR B) · vulnerable linter packages cleared (alert #48) · expert review panel (#57)
- **Nov 10:** search cap and spend safeguards
- **Nov 8:** honest cards
- **Nov 7:** page-count length rules · taste profile, judge and baseline

## After v0
Collection and You tabs, sign-in, public launch. See the [roadmap](./product/roadmap-and-backlog.md).

---

**How this page works:** updated only when something changes (a status, a column move, the plan itself), and reviewed in full at each checkpoint. Done milestones stay in the table until the next checkpoint, then move to Shipped. When v0 ships, this page is archived as a dated snapshot and rewritten for the next target.
