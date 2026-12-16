# evals/drafts/

Where new held-out readers are drafted and checked before they're sealed (decision 3.28; plan in `docs/quality/test-readers-v2-plan.md`). The drafting agents can read and write here; Claude's permission block covers only `evals/cases/heldout-*`.

The promote step (next PR) is the only thing that writes a held-out set into `evals/cases/`. The drafts are removed when the set is frozen. Never draft from the engine's past results.
