# Architecture

> **Status:** Living · The big picture: how the engine runs today and where the app is heading. Detail lives next to the code ([`lib/engine/CLAUDE.md`](../../lib/engine/CLAUDE.md) for the pipeline, [`lib/ai/CLAUDE.md`](../../lib/ai/CLAUDE.md) for models); speed and cost figures live in the [plan](../plan.md). Last updated Dec 2, 2026.

## Today: one engine behind one API route
`app/api/recommend/route.ts` takes a taste profile (or the older free-text paragraph) and returns three picks (the [spec §4b](../product/spec.md) contract). The route is only the front door; the pipeline is `recommend()` in `lib/engine/recommend.ts`, one folder per stage (decision 14.5).

```mermaid
flowchart LR
  IN[Taste profile] --> B[Reader brief<br/>written in code]
  B --> T[Taste → Hardcover tags]
  B --> OL[Open Library searches<br/>up to 3 search turns]
  T --> HC[Hardcover pool<br/>one fixed fetch]
  OL --> M[Merge, dedupe, shuffle]
  HC --> M
  M --> LF[Length filter<br/>when a length is asked]
  LF --> S[Choose 3 picks<br/>streamed]
  S --> G[Grounding check<br/>pick must be in the pool]
  G -. miss: rerun, up to 3 tries .-> S
  G --> L[Catalog lookup per pick]
  L --> C[Write each card]
  C --> V[Check lengths · shorten once]
  L --> D[Description check<br/>when flagged]
  V --> OUT[Three picks]
  D --> OUT
```

A pick that isn't in the pool reruns the whole choice, up to 3 tries, then fails cleanly (decision 5.6). How picks are chosen is a setting (`ENGINE_SELECTION`, decision 6.13; see [`lib/engine/CLAUDE.md`](../../lib/engine/CLAUDE.md)). Every model call goes through the AI gateway (`lib/ai/`, decision 14.4); which model does each job is a setting in `lib/ai/slots.ts`, not a fixed choice (decision 14.3). Every outside call has a time limit, and a temporary model failure retries once (decision 6.29). The rules the code enforces are in the root [`CLAUDE.md`](../../CLAUDE.md#rules-the-code-enforces-never-weaken-them).

**Where the engine is going:** the book index replaces live search. Code builds a shortlist of about 40 books from our own records, and the model only chooses ([book index design](./book-index-design.md), decision 6.25).

## Heading: features on shared infrastructure
The app is organized by feature, on top of shared infrastructure that every feature uses ([repo guide](./repo-guide.md)). Every swappable part sits behind a contract ([contracts and adapters](./contracts-and-adapters.md)). Retrieval moves from live catalog search to our own book index ([book index design](./book-index-design.md)).

```mermaid
flowchart LR
  UI[features/discover<br/>screens + theme] --> API[app/api/recommend]
  API --> SEC[InputGuard + RateLimiter]
  SEC --> P[lib/engine pipeline]
  P --> Q[QuestionChooser + TasteProfile]
  P --> IDX[Book index<br/>shortlist of ~40, built in code]
  IDX --> SEL[choose 3 picks]
  SEL --> VER[grounding + verify]
  VER --> CARDS[cards + covers]
  SEL -.-> AI[AI gateway → slots.ts]
  CARDS -.-> AI
  IDX --- DB[(Postgres on Neon<br/>storage contracts)]
  FB[features/feedback] --> DB
```

Every box talks to the next through a contract; the storage side has four ([decision 14.7](../decisions.md)). Dotted lines are AI jobs, each choosing its model in one settings file. The book index replaces live search only after it beats today's engine (decision 6.21).

## Hosting
Vercel (Hobby plan), private: Deployment Protection is on for all deployments. Production keys are Vercel secrets in a separate, spend-capped API workspace. The recommend route allows up to 300 seconds.
