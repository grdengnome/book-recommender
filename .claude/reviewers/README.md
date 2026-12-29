# The expert panel

> **Status:** In use from Nov 29, 2026 (decision 11.12). Each expert is one versioned file in this folder. Change them only through a pull request.

The reviewer (`.claude/commands/review-pr.md`) checks a change against **our own rules**. The panel checks it against **the outside world's best practice**: each expert is a specialist whose checklist is tied to named primary sources (Anthropic's docs, OWASP, Google SRE, npm and OpenSSF guidance). On Nov 29, two experts found real gaps that our own rules couldn't have caught: Anthropic's retry advice on PR #55, and a 4-day-old package version on PR #56.

## The experts

| Expert | File | Called in when a change touches |
|---|---|---|
| Reliability | `reliability.md` | Outside calls (models, catalogs, databases), timeouts, retries, error handling, the route, deploy settings |
| Supply chain | `supply-chain.md` | `package.json`, `package-lock.json`, `.github/workflows/`, `.github/dependabot.yml`, any new outside package or service |
| App security | `app-security.md` | The route, input checks, secrets, logs, error bodies, anything storing or returning data |
| AI safety | `ai-safety.md` | Prompts, what the model sees, reader text reaching a model, model output reaching readers |
| Cost and performance | `cost-performance.md` | Model choice (`lib/ai/slots.ts`), the number or size of model calls, caching, search caps, anything on the request's critical path |
| Eval methods | `eval-methods.md` | `evals/`, the judge, test readers, scorecards, the readiness bar |
| Data and privacy | `data-privacy.md` | Stored data, logs, traces, the database (when it arrives), anything that could hold readers' answers |
| Docs and knowledge | `docs-knowledge.md` | Any `CLAUDE.md`, living docs in `docs/`, READMEs, and `.claude/` instruction files (decision 11.14) |

**Not yet:** design and accessibility (added when screens are built), and the database specialist (folded into data and privacy until Neon arrives). An expert is added when the app grows into its area, not before (the YAGNI rule).

## Routing: which experts review a PR

The reviewer picks experts mostly from **what the PR touches**, using the table above. Two rows need a quick reading of the change: "any prompt text" and "if picks could change". When in doubt, include the expert.

| PR touches | Experts |
|---|---|
| `lib/ai/**` | Reliability, Cost and performance |
| `lib/engine/picks/**`, `lib/engine/profile/**`, any prompt text | AI safety, plus Eval methods if picks could change |
| `app/api/**`, `lib/engine/profile/validateProfile.ts` | App security, AI safety |
| `lib/engine/pool/**` (grounding, the length filter) | AI safety, Eval methods |
| `lib/engine/cards/**` (the text readers see) | AI safety |
| `lib/engine/sources/**`, `lib/engine/verify/**` | Reliability |
| `lib/engine/recommend.ts` | Reliability, plus whichever of the above the change touches |
| `evals/**`, `docs/quality/readiness-bar.md` | Eval methods |
| `package.json`, `package-lock.json`, `.github/**` | Supply chain |
| `lib/trace/**`, `lib/books/**`, logs, stored data, `.local/` paths | Data and privacy |
| Any `CLAUDE.md`, `docs/**`, `README.md` files, `.claude/**` | Docs and knowledge, **on top of the 3** (decision 11.14): when the doc change only follows the code, a light check that the docs match the change |
| Docs only | Docs and knowledge, plus the expert for any doc named above (such as `docs/quality/readiness-bar.md`) |

- **At most 3 experts per PR,** not counting Docs and knowledge. If more match, choose those closest to what reaches readers, safety or money, and name the ones skipped in the review.
- **The owner can always ask for an extra expert.**

## How an expert reviews

1. **Read the change and its intent,** plus the expert's own file.
2. **Check against the named sources.** Fetch them when the question turns on current facts (a provider's limits, an advisory, a standard's wording), and cite the URL for every claim that comes from a source.
3. **Report only findings at 80%+ confidence.** Each finding states "given X, Y goes wrong", gives its urgency level (below), and gives the fix.
4. **Give a verdict:** merge as-is, merge with tweaks (listed), or rework.
5. **Keep it short and in plain language.** The owner is a product manager, not a developer.

## Urgency levels: what happens to a finding

| Level | Meaning | When it's fixed |
|---|---|---|
| **P0, critical** | Exploitable or broken now: data leaks, someone can run up costs, readers get wrong or unsafe results | At once, in its own PR, before other work |
| **P1, high** | A real failure that's likely to happen | Before the next milestone (the next build gate, or the friend test) |
| **P2, medium** | Real but unlikely, or a quality dent | Grouped into themed PRs, each with a target milestone |
| **P3, low** | Nice to have | Backlog; done when that code is touched anyway, or never |

In a PR review, any concrete failure the PR itself introduces is **must fix**, whoever finds it, and so are P0 and P1 findings. Other P2 and P3 findings are suggestions the owner schedules. If a must-fix change would alter what readers notice, or what the model sees or how it chooses, it's a decision, and the merge waits for the owner.

## Fixing without changing what the app is

- **Fix or decision?** Anything a reader would notice, or any change to what the model sees or how it chooses, is a **decision** for the owner, brought with options and pros and cons. It isn't slipped in as a fix.
- **One concern per PR, kept small.** No "while I'm in here" rewrites.
- **Proof:**
  - each fix comes with a test that fails before and passes after
  - each fix is mutation-checked: break it, and its test must fail
  - the golden test shows nothing else the engine sends changed
  - changes to picks also need an eval showing quality didn't drop
- **Engine changes ship behind a setting,** so they can be switched off without a code change.
- **Every finding goes in the findings register** of the review or sweep it came from, with its level, destination and status.

## Cadence

| When | What |
|---|---|
| Every PR | The routed experts (above); docs-only PRs get Docs and knowledge |
| Each build gate (decision 9.14) | A sweep of what that stage built |
| Before the friend test | The readiness review: every expert, plus a threat model (how could this be abused or break?) |
| Quarterly, at the checkpoint | A light drift sweep (new advisories, changed docs, new models, docs that drifted from decisions or code), plus the panel reviewing itself |

## How the panel improves

An expert file changes, through a PR, when:
1. **A bug slips past review.** The escaped-bug log ([`docs/quality/escaped-bugs.md`](../../docs/quality/escaped-bugs.md)) names which expert should have caught it, and that expert's checklist gets the missing item.
2. **Its track record says so.** [`docs/quality/expert-panel-log.md`](../../docs/quality/expert-panel-log.md) records what each expert found on each review. An expert that keeps finding nothing is trimmed or dropped; one that keeps finding the same kind of issue gets that turned into an automatic check.
3. **Its sources change:** a new Anthropic doc, OWASP edition, attack type or advisory.
4. **The app grows into its area:** a new expert, or new checklist items, arrives with the feature.

**Promoting a finding to a rule:** when a finding reflects a lasting principle (not a one-off bug) that would apply to future changes in that area, it becomes a rule in `CLAUDE.md` and the reviewer's checklist (`.claude/commands/review-pr.md`), in the same PR, with the owner's OK. Most findings won't qualify. Example: Anthropic's retry advice (PR #55) became the `CLAUDE.md` rule on following the provider's retry advice.

Each expert file has a **Version** and **Last updated** line. Bump them with every change.

**An honest limit:** the experts are Claude agents with different instructions and sources, not independent people. Tying every claim to an outside source and an automatic tool reduces the blind spots they share. A paid human security review is still the gold standard before public launch (see `docs/engineering/code-review.md`).
