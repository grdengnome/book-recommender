# Book Recommender plan

> **Updated:** Dec 29, 2026 · **Next checkpoint:** mid-January 2027, then monthly (decision 9.15; includes a full read-through of every `CLAUDE.md`)
> The one-page view of where the project is and what's next. Detail lives elsewhere: [progress log](./progress-log.md) (what happened) · [decisions](./decisions.md) (why) · [roadmap](./product/roadmap-and-backlog.md) (ideas) · [v0 scope](./product/v0-scope.md) (the full v0 list).

## 🎯 Current target: v0
A private preview for a few friends that proves three things: **the engine works, the question flow is enjoyable, and the books fit.**

**Waiting on Grim (not urgent):** a project email address (contact for Open Library) · Recraft and fal accounts, once the image bake-off's contents are settled

## Now / Next / Later

| Now (max 3) | Next | Later |
|---|---|---|
| Book index build (stage 1, test readers v2, done: 60 held-out readers frozen ([plan](./quality/test-readers-v2-plan.md)); stage 2, the tag vocabulary, done: Gate 1 narrowly missed at 77%, and Grim chose to go ahead ([plan](./quality/tag-vocabulary-plan.md), decision 6.32); stage 3, the books side of the database, built and live on Neon; next stage 4, the pipeline that fills it; with the Dec 1 sweep's fixes ([register](./quality/sweep-2026-12.md))) | Starter index in the engine | Friend test, then fixes (after a readiness review with a threat model) |
| Eval cost fixes and a bigger reader set | Café screens in the new style (after the design baseline, 9.15) | More themes (up to 5) |
|  | Image bake-off (style, then tool) · Feedback, retry paths, coming-soon doorways · live monitoring (including an alert when the Anthropic spend cap is hit) with a smoke test on previews, plus PR E (catalog text as data) and the reliability PR, all before the friend test | |

## Milestones

| Milestone | Appetite | Status |
|---|---|---|
| Engine at the v0 bar | 4 sessions | 🟡 Figuring out |
| Database and starter book index | 4 sessions | 🟡 Figuring out |
| App skeleton and trust basics | 3 sessions | ⚪ Not started |
| Design baseline (bake-off, art direction, key screens, book study; after the engine and app structure, 9.15) | 6 sessions | ⚪ Not started |
| Café path end to end | 6 sessions | ⚪ Not started |
| Friend test (3–4 readers) | 2 sessions | ⚪ Not started |

Status: ⚪ Not started · 🟡 Figuring out · 🔵 Executing · 🟢 Done. Appetite is the time a milestone is worth, set in advance; if it runs over, we cut scope or decide again.

## Out of scope for v0
Sign-in · shelf, collection and ranking · trained style model · advanced motion · logo, mascot and per-theme typography · design-system lock · app store.

## Budget and top risks
- **Budget:** evals capped at $25 a month; a smoke test before every paid run.
- **Risks:** an unnoticed spend-cap or service outage once readers arrive (covered by live monitoring) · engine speed (about 35s today; tracked, not gated, until targets are set from a trace and the index pilot, decisions 6.27 and 3.18) · the bake-off running long · scope creep.

## Shipped
- **Dec 29:** the book database is live on Neon: the app's login can only read, books keep their IDs for good, and one command sets it all up and checks it (decision 6.33)
- **Dec 27:** index stage 2 done: 60 mood words, an AI tagger, and an 80-book trial that Grim judged blind. 77% of its moods fit, just under the 80% goal; it goes ahead with moods weighted by strength (decision 6.32)
- **Dec 21:** test readers v2 done: 60 held-out readers written, blind-checked, reviewed and frozen, ready for stage 8 (decision 3.28)
- **Dec 17:** the drafting kit for held-out readers, and the first 10 written, blind-checked and sealed; all 10 ran cleanly in the pilot (decision 3.28)
- **Dec 15:** test readers v2 plan frozen; held-out readers sealed in code (one front door, totals only, permissions; decision 3.28)
- **Dec 14:** comparisons flag a "real" result as fragile when only a few readers changed, so a lucky wobble isn't acted on (decision 3.27)
- **Dec 13:** D3c, the noise check: stage 8 needs about 60 new held-out readers, graded twice; today's engine led plain Claude by 10+ in both runs (decisions 3.25, 3.26)
- **Dec 13:** December checkpoint: scope kept, design after the app's structure, monthly checkpoints (decision 9.15)
- **Dec 13:** the final judge attempt missed its mark, so judge work is closed: today's judge stays, with its strengths and limits written down (decision 3.24)
- **Dec 12:** judge bake-off, stage 1: neither alternative beat today's judge, which stays (decision 3.23)
- **Dec 10:** diagnosis: the judge reads the profile but grades by surface resemblance, generously
- **Dec 8:** the judge checked against real readers (PR D3b): it beats chance but not popularity, a known limitation to fix next
- **Dec 7:** the judge is checked on close calls, and the second judge on a random sample (PR D3a)
- **Dec 6:** the report card shows its margin of error (PR D2) · the cross-spawn security fix (#62)
- **Dec 5:** the scorecard tells the truth (PR D1)
- **Dec 5:** input limits on every request (PR C, #65)
- **Dec 2:** docs cleanup from the sweep (stale docs, one-page plan, "Changes to key documents" in every PR)
- **Dec 1:** expert sweep of the whole app (8 experts, 29 findings confirmed, no P0s) · Dependabot #59
- **Nov 30:** `CLAUDE.md` split into a durable root file and folder files, with a test that keeps them true · a docs expert joins the panel
- **Nov 29:** model calls recover from drops and stalls (PR B) · vulnerable linter packages cleared (alert #48) · expert review panel (#57)
- **Nov 10:** search cap and spend safeguards
- **Nov 8:** honest cards
- **Nov 7:** page-count length rules · taste profile, judge and baseline

## After v0
Collection and You tabs, sign-in, public launch. See the [roadmap](./product/roadmap-and-backlog.md).

---

**How this page works:** updated only when something changes (a status, a column move, the plan itself), and reviewed in full at each checkpoint. One Now / Next / Later only: no parallel tables (Grim, Dec 1). **The [plan page](https://claude.ai/artifact/M6hUcfsdSdoviz5aHUYS24) mirrors this file:** any PR that changes this file republishes the page in the same session. Done milestones stay in the table until the next checkpoint, then move to Shipped. When v0 ships, this page is archived as a dated snapshot and rewritten for the next target.
