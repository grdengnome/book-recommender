// The AI contract (decisions 14.1 and 14.3). Engine code never calls a model provider
// directly: it asks lib/ai/gateway.ts for the model assigned to its job, builds its request,
// and sends it through the gateway. Each provider is an adapter that implements AiProvider.
//
// Request and response bodies use Anthropic's Messages API shape for now. A provider-neutral
// shape is added the first time another provider is actually tested (the YAGNI guardrail in
// docs/engineering/contracts-and-adapters.md); that adapter translates to and from this shape.

// One slot per AI job. Which model fills each slot lives in lib/ai/slots.ts.
// bookTagging is a build-time job (decision 6.31): it fills the index and never runs for readers.
// The last four are eval jobs (decision 3.8): they score or stand in for the engine, never run for readers.
export type AiJob =
  | "tagMapping"
  | "selection"
  | "finalChoice"
  | "cardWriting"
  | "shortening"
  | "descriptionCheck"
  | "bookTagging"
  | "evalJudge"
  | "evalSecondJudge"
  | "evalBaseline"
  | "evalTagReviewer";

export type ProviderId = "anthropic";

export type AiRequestBody = Record<string, unknown> & { model: string };

export type AiBlock = Record<string, unknown> & { type: string; text?: string };

export type AiMessage = Record<string, unknown> & {
  content?: AiBlock[];
  stop_reason?: string;
  usage?: Record<string, unknown>;
  error?: unknown;
};

export interface AiResponse {
  ok: boolean;
  status: number;
  data: AiMessage;
  // On an error reply, the provider's own advice when it gives any: whether retrying can help
  // (absent: no advice), and how long to wait first.
  retryAdvice?: { retry?: boolean; afterMs?: number };
  // The provider's ID for this call, for its support team. Logged on failures, never shown to readers.
  requestId?: string;
}

export interface AiCallOptions {
  // Aborts the call after this many milliseconds; the error's name is "TimeoutError".
  timeoutMs?: number;
}

export interface AiStreamOptions extends AiCallOptions {
  // Aborts a streamed call that sends nothing at all for this many milliseconds (a stalled
  // connection); the error's name is "TimeoutError". timeoutMs still caps the whole call.
  idleTimeoutMs?: number;
}

export interface AiProvider {
  id: ProviderId;
  // A readable reason the provider can't be used (e.g. a missing key), or null if it's ready.
  missingConfig(): string | null;
  // Throws on network failure or timeout, like fetch; an error reply comes back with ok: false.
  send(body: AiRequestBody, options?: AiCallOptions): Promise<AiResponse>;
  // Same, streamed: onText receives each piece of answer text as it arrives, and the result
  // is the same message object send would have returned. The body must say stream: true.
  // Also throws if the connection drops mid-answer or sends something unreadable.
  stream(body: AiRequestBody, onText?: (delta: string) => void, options?: AiStreamOptions): Promise<AiResponse>;
  // Whether an error reply is temporary (overloaded, rate-limited, a server fault), so the same
  // request may succeed if sent again. A request the provider rejects as wrong is not.
  isTemporaryFailure(res: AiResponse): boolean;
}
