# Contracts and adapters: keeping every part swappable

> **Status:** Living · Agreed Oct 28, 2026 ([decision 14.1](../decisions.md)). Describes the design: each contract is built when its part is built. What's built today is in the code (`lib/contracts/`); what's next is in the [plan](../plan.md). Last updated Dec 2, 2026.

## The principle
New AI models and tools appear constantly, and the book recommender will keep changing. Changing the UI, data storage, question flow, a model, a book source or a theme must not break the rest of the app. Each part plugs into the wider infrastructure, and as many parts as reasonable follow this rule.

## How it works ("ports and adapters")
- **Every swappable part talks to the rest through a contract:** a short, written description (a TypeScript type) of what goes in and what comes out. The rest of the app only knows the contract, never the specific tool behind it.
- **Adapters plug into contracts.** Anthropic is one adapter for the AI contract; Open Library and Hardcover are adapters for the book-source contract; a database is an adapter for the storage contract. Swapping means writing a new adapter and changing one setting.
- **Settings, not code, choose the adapter.** One settings file per area, for example `lib/ai/slots.ts` (which model does which job), the active store, the active themes.
- **Content as data.** Questions, themes, rarity rules and copy live as data files, so they change without touching code.
- **Contract tests.** Each contract has a small test every adapter must pass, run on every pull request, so a swap that breaks something is caught before it merges.
- **Feature flags.** New or experimental parts (a new question format, a Three.js book) can run alongside the old version until they prove themselves.
- **Every output records which engine made it,** so a card or recommendation can always be traced to the model and source behind it.

## Model choice is never permanent (decision 14.3)
- **Every AI job has its own slot,** and each slot can use any model or provider. Today's choices are in `lib/ai/slots.ts`; they're where we are, not where we stop.
- **The rule is the best balance of speed and quality** for that job. A heavy judgment call (choosing the three picks) may justify a larger model; a quick check may not.
- **Changes are proven, not assumed:** each slot's eval and timing must hold or improve before a new model goes live.
- **How models run is part of the choice.** Running jobs in parallel, streaming partial results, caching repeated work, routing small jobs to fast models, and starting work early (preparing the table while the reader is still answering) are all levers. The engine already streams the selection and writes the three cards in parallel; finding more of these is an ongoing track (see the [roadmap](../product/roadmap-and-backlog.md)).
- **Re-checked when the field moves:** new models are logged in the Tool Radar and tested against a slot when that slot is next worked on.

## The guardrail: YAGNI ("You Aren't Gonna Need It")
A contract has costs: an extra layer, a guess about the future, and upkeep. Add one only when at least one of these is true:
1. **Two or more options already exist** (Open Library and Hardcover; the five themes).
2. **A swap is planned or being tested** (the image bake-off, the Three.js book, the cover enhancer test).
3. **It depends on an outside company or service** (AI models, data storage, book catalogs).
4. **It's expensive to change later** (storage and sign-in, because real readers' data ends up inside them).

Otherwise keep plain code: a screen's layout, a button style, small helpers. If a plain piece later gets a real second option, add the contract then. Placeholders for future features are a type or a short note, not empty folders.

## Contracts
| Area | Contract | v0 adapter(s) | Could be swapped for |
|---|---|---|---|
| AI jobs | `AiSlot` per job, through `lib/ai/gateway.ts` + `slots.ts` (built) | Anthropic; the job list and today's model for each live in [`lib/ai/slots.ts`](../../lib/ai/slots.ts) and [`lib/ai/CLAUDE.md`](../../lib/ai/CLAUDE.md) | Any model or provider, per job |
| Book sources | `BookSource` (deferred, see below) | Open Library, Hardcover | Google Books, ISBNdb, curated lists |
| Covers | `CoverSource`, `CoverEnhancer` | Open Library / Hardcover covers; EDSR-class faithful upscaler | Stronger upscalers, paid cover sources |
| Images | `ImageGenerator` (asset pipeline, not run per request) | Image bake-off winner | Any generator, or a trained style model |
| Storage | Four storage contracts ([decision 14.7](../decisions.md)) | Postgres on Neon ([decision 6.22](../decisions.md)); file storage for covers | Any database or file store |
| Question flow | `QuestionBank` (data), `QuestionChooser`, `TasteProfile` (built: `lib/contracts/tasteProfile.ts`, decision 2.24) | v2 bank, simple chooser; profile v1 with slot settings as data in `lib/engine/profile/slots.ts` | New formats, a smarter chooser, new slots |
| Themes | `Theme` (tokens, scenes, wrapping, copy, motion) | Café, Mystery, Fantasy, Superhero, Sci-fi | New and seasonal themes |
| Reveal | `RevealBook` renderer, `RevealAnimation` | CSS 3D book; v0 animation set | Three.js book; new animations |
| Security | `InputGuard`, `RateLimiter` | Basic guard; per-visitor limit | Stronger guard, another limiter |
| Later | `Auth`, `Analytics`, `Shelf`, `Ranking`, `Collection`, `Notifications` | Placeholder types only | Chosen when built |

## Design notes
- **The AI gateway is the model for the others:** every model call goes through `lib/ai/gateway.ts`, and an `AI_SLOT_<JOB>` setting can override one job's model for an experiment. Requests still use Anthropic's message format; a provider-neutral format arrives with the first non-Anthropic adapter (YAGNI).
- **A shared `BookSource` contract is deferred.** Open Library is searched by the model, round by round; Hardcover is fetched once, up front. A common shape now would be a guess, so it waits until a third source is actually tried (or the book index replaces live search). Until then the merge step (`lib/engine/pool/`) is where the sources meet.
