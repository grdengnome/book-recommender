# lib/ai/: the AI gateway

Loaded when you work in this folder. **Update this file in the same PR as any change to how the gateway works.**

## Why it exists

Models improve monthly, so no model choice is permanent (14.3). Every AI job has its own slot and uses whichever model gives the best balance of speed and quality for that job (14.6). This folder makes a model change one setting plus an eval, instead of a code change across the engine.

## Files

- **`gateway.ts`** is the only way to call a model:
  - `modelFor(job)` gives a job's model.
  - `callModel` and `streamModel` send a request.
  - `streamModelWithRetry` adds one retry after a temporary failure.
- **`slots.ts`** says which model does each job, with each job's purpose. Engine jobs serve readers; eval jobs (the judge, the second judge and the plain-Claude baseline) never do; build-time jobs (book tagging, 6.31) fill the index and never do either.
- **`models.ts`** lists each model's provider and price.
- **`anthropic.ts`** is the only code that talks to Anthropic: key, headers, timeouts and streaming. It uses plain `fetch` to the Messages API, with no SDK unless there's a concrete need.
- **The contract** is `lib/contracts/ai.ts`.

## Rules

- **Nothing outside this folder names a model or talks to a provider.** `tests/ai-gateway.test.mts` fails if anything does.
- **A new AI job gets its own slot** in `slots.ts` and the contract, plus its own `AI_SLOT_<JOB>` override: in `.env.example` for an engine or build-time job, in `evals/README.md` for an eval job.
- **Changing a slot's model:** edit one line in `slots.ts`, then run that job's eval and timing. It ships only if quality holds and speed or cost improves (14.3).
- **For an experiment, use `AI_SLOT_<JOB>`** instead of editing code. An unknown model name falls back to the default with a warning.
- **Requests use Anthropic's message format for now.** A provider-neutral format arrives with the first non-Anthropic adapter, not before (YAGNI; 14.4).
- **How models run is part of the choice:** parallel calls, streaming, prompt caching and routing by job size. Look for these levers whenever a slot is worked on.
