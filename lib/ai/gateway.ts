// The AI gateway (decisions 14.1 and 14.3): the one front door for every model call.
//
// Engine code asks for the model assigned to its job (modelFor), builds its request with that
// model, and sends it with callModel or streamModel. The gateway picks the provider adapter
// that serves the model (lib/ai/models.ts) and hands the request over unchanged. So changing
// which model does a job is one line in lib/ai/slots.ts (or one override setting), and adding
// a provider is one new adapter here; no engine file changes.
import type { AiCallOptions, AiJob, AiProvider, AiRequestBody, AiResponse, AiStreamOptions, ProviderId } from "../contracts/ai";
import { anthropicProvider } from "./anthropic";
import { MODELS } from "./models";
import { AI_SLOTS } from "./slots";

const PROVIDERS: Record<ProviderId, AiProvider> = {
  anthropic: anthropicProvider,
};

const warnedOverrides = new Set<string>();

// The model for a job: its override setting if that names a known model, else the slot's
// default. Read on every call, so a changed setting applies without a restart in tests.
export function modelFor(job: AiJob): string {
  const slot = AI_SLOTS[job];
  const override = process.env[slot.envOverride]?.trim();
  if (!override) return slot.model;
  if (MODELS[override]) return override;
  if (!warnedOverrides.has(override)) {
    warnedOverrides.add(override);
    console.warn(`AI gateway: ${slot.envOverride}=${override} isn't in lib/ai/models.ts; using ${slot.model}`);
  }
  return slot.model;
}

function providerFor(model: string): AiProvider {
  const info = MODELS[model];
  if (!info) throw new Error(`AI gateway: unknown model "${model}"; add it to lib/ai/models.ts`);
  return PROVIDERS[info.provider];
}

// A readable reason the engine can't call its models (e.g. a missing key), or null if every
// provider the current slots use is ready. The recommend route checks this before starting.
export function aiConfigError(): string | null {
  const jobs = Object.keys(AI_SLOTS) as AiJob[];
  const providers = new Set(jobs.map((job) => providerFor(modelFor(job))));
  for (const provider of providers) {
    const problem = provider.missingConfig();
    if (problem) return problem;
  }
  return null;
}

export function callModel(body: AiRequestBody, options?: AiCallOptions): Promise<AiResponse> {
  return providerFor(body.model).send(body, options);
}

export function streamModel(
  body: AiRequestBody,
  onText?: (delta: string) => void,
  options?: AiStreamOptions,
): Promise<AiResponse> {
  return providerFor(body.model).stream(body, onText, options);
}

export interface RetryOptions {
  // Total tries, the first included (default 2: one retry).
  attempts?: number;
  // Pause before a retry, so a briefly overloaded service gets a moment (default 1s). When the
  // provider asks for a longer wait (retry-after), that wait is used instead.
  retryDelayMs?: number;
  // The longest provider-requested wait worth sitting through (default 10s); asked to wait
  // longer, the call fails now instead, as the retry would likely come too late to help.
  maxAdvisedWaitMs?: number;
  // Asked before each retry; false stops early (e.g. too little of the request's time is left).
  canRetry?: () => boolean;
}

export interface StreamResult {
  // The last reply received, or null if the last try failed without one (a dropped connection,
  // a timeout); then `error` holds what it threw. A reply may be an error reply (ok: false).
  response: AiResponse | null;
  error: unknown;
  // One plain line per failed try, for the server log and the trace. Never sent to readers.
  failures: string[];
}

function describeFailure(err: unknown): string {
  if (err instanceof Error || err instanceof DOMException) return `${err.name}: ${err.message}`;
  return String(err);
}

// A streamed call that tries again after a temporary failure: a dropped connection, a timeout,
// an unreadable stream, or an error reply the provider marks as temporary (overloaded, rate
// limited, a server fault). A request rejected as wrong isn't retried: it would fail the same way.
// startAttempt runs before each try and returns that try's text handler, so the caller can
// throw away whatever a failed try had started. Its signal is cancelled the moment that try
// fails, so work the try started can stop (a successful try's signal is never cancelled).
// Never throws for a failed call.
export async function streamModelWithRetry(
  body: AiRequestBody,
  startAttempt: (attempt: number, cancelled: AbortSignal) => ((delta: string) => void) | undefined,
  options: AiStreamOptions & RetryOptions = {},
): Promise<StreamResult> {
  const { attempts = 2, retryDelayMs = 1_000, maxAdvisedWaitMs = 10_000, canRetry = () => true, ...streamOptions } = options;
  const provider = providerFor(body.model);
  const failures: string[] = [];
  let response: AiResponse | null = null;
  let error: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const thisTry = new AbortController();
    let wait = retryDelayMs;
    try {
      response = await provider.stream(body, startAttempt(attempt, thisTry.signal), streamOptions);
      error = null;
      if (response.ok) return { response, error, failures };
      thisTry.abort();
      const id = response.requestId ? `, request-id ${response.requestId}` : "";
      if (!provider.isTemporaryFailure(response)) {
        failures.push(`HTTP ${response.status} (not retried${id})`);
        return { response, error, failures };
      }
      const advised = response.retryAdvice?.afterMs;
      if (advised !== undefined && advised > maxAdvisedWaitMs) {
        failures.push(`HTTP ${response.status} (temporary, but asked to wait ${Math.round(advised / 1000)}s: not retried${id})`);
        break;
      }
      wait = Math.max(retryDelayMs, advised ?? 0);
      failures.push(`HTTP ${response.status} (temporary${id})`);
    } catch (err) {
      thisTry.abort();
      response = null;
      error = err;
      failures.push(describeFailure(err));
    }
    if (attempt === attempts || !canRetry()) break;
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  return { response, error, failures };
}
