// Anthropic adapter for the AI contract (lib/contracts/ai.ts). The only code that talks to
// api.anthropic.com: plain fetch to the Messages API, no SDK (CLAUDE.md). Holds the address,
// API version, key and headers, the per-call timeout, and streaming.
//
// stream() rebuilds the same message object the non-streaming API returns (content blocks,
// including thinking with its signature and tool_use with its parsed input; stop_reason;
// usage), so callers use a streamed answer exactly like a plain one. Like send(), it throws
// on a failed connection: a drop mid-answer, an unreadable event, or a timeout (the whole
// call, or a silence: Anthropic sends keep-alive pings, so a silent stream is a stuck one).
import type { AiBlock, AiCallOptions, AiMessage, AiProvider, AiRequestBody, AiResponse, AiStreamOptions } from "../contracts/ai";

const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2023-06-01";
const MISSING_KEY = "ANTHROPIC_API_KEY is not set";

function headers(): Record<string, string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error(MISSING_KEY);
  return { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": API_VERSION };
}

async function send(body: AiRequestBody, options: AiCallOptions = {}): Promise<AiResponse> {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
    ...(options.timeoutMs ? { signal: AbortSignal.timeout(options.timeoutMs) } : {}),
  });
  const data = await res.json();
  return res.ok ? { ok: true, status: res.status, data } : errorReply(res, data);
}

// Anthropic's advice on an error reply (https://platform.claude.com/docs/en/api/errors):
// `x-should-retry` says whether to retry; `retry-after-ms` or `retry-after` (seconds, or a date)
// says how long to wait; `request-id` identifies the call for Anthropic support.
function readRetryAfterMs(res: Response): number | undefined {
  const ms = Number(res.headers.get("retry-after-ms"));
  if (res.headers.get("retry-after-ms") !== null && Number.isFinite(ms) && ms >= 0) return ms;
  const after = res.headers.get("retry-after");
  if (after === null) return undefined;
  const seconds = Number(after);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(after);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

function errorReply(res: Response, data: AiMessage, status = res.status): AiResponse {
  const shouldRetry = res.headers.get("x-should-retry");
  const afterMs = readRetryAfterMs(res);
  const retryAdvice = {
    ...(shouldRetry === "true" || shouldRetry === "false" ? { retry: shouldRetry === "true" } : {}),
    ...(afterMs !== undefined ? { afterMs } : {}),
  };
  const requestId = res.headers.get("request-id") ?? undefined;
  return {
    ok: false,
    status,
    data,
    ...(Object.keys(retryAdvice).length ? { retryAdvice } : {}),
    ...(requestId ? { requestId } : {}),
  };
}

function mergeUsage(into: Record<string, unknown>, add: Record<string, unknown> | undefined) {
  for (const [k, v] of Object.entries(add ?? {})) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      into[k] = { ...((into[k] as Record<string, unknown>) ?? {}), ...(v as Record<string, unknown>) };
    } else if (v !== null && v !== undefined) into[k] = v;
  }
}

// A stream event that isn't valid JSON is a broken connection, not an answer. The error names
// no event content, so nothing the model wrote reaches a log through it.
function parseEvent(json: string): Record<string, unknown> {
  try {
    return JSON.parse(json);
  } catch {
    throw new Error("Anthropic stream sent an unreadable event");
  }
}

function timeoutError(what: string): DOMException {
  return new DOMException(`Anthropic stream ${what}`, "TimeoutError");
}

async function stream(
  body: AiRequestBody,
  onText?: (delta: string) => void,
  options: AiStreamOptions = {},
): Promise<AiResponse> {
  // One controller ends the call for either limit; its reason says which one fired.
  const controller = new AbortController();
  const { timeoutMs, idleTimeoutMs } = options;
  const totalTimer = timeoutMs
    ? setTimeout(() => controller.abort(timeoutError(`took longer than ${timeoutMs}ms`)), timeoutMs)
    : undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const resetSilence = () => {
    if (!idleTimeoutMs) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => controller.abort(timeoutError(`sent nothing for ${idleTimeoutMs}ms`)), idleTimeoutMs);
  };

  try {
    resetSilence();
    const res = await fetch(API_URL, {
      method: "POST",
      headers: headers(),
      // The caller's body must already say stream: true, so what it records is what was sent.
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({ error: { message: `HTTP ${res.status}` } }));
      return errorReply(res, data);
    }

    const message: AiMessage = { content: [] };
    const partialJson = new Map<number, string>();
    const decoder = new TextDecoder();
    const reader = res.body.getReader();
    let buffer = "";
    let streamError: unknown = null;

    const handle = (event: Record<string, unknown>) => {
      const content = message.content!;
      switch (event.type) {
        case "message_start": {
          const start = { ...(event.message as Record<string, unknown>) };
          const usage = start.usage as Record<string, unknown> | undefined;
          delete start.content;
          delete start.usage;
          Object.assign(message, start);
          message.usage = {};
          mergeUsage(message.usage, usage);
          break;
        }
        case "content_block_start":
          content[event.index as number] = { ...(event.content_block as AiBlock) };
          break;
        case "content_block_delta": {
          const i = event.index as number;
          const block = content[i];
          const d = event.delta as Record<string, string>;
          if (d.type === "text_delta") {
            block.text = String(block.text ?? "") + d.text;
            onText?.(d.text);
          } else if (d.type === "thinking_delta") block.thinking = String(block.thinking ?? "") + d.thinking;
          else if (d.type === "signature_delta") block.signature = String(block.signature ?? "") + d.signature;
          else if (d.type === "input_json_delta") partialJson.set(i, (partialJson.get(i) ?? "") + d.partial_json);
          break;
        }
        case "content_block_stop": {
          const i = event.index as number;
          if (content[i]?.type === "tool_use") {
            const json = partialJson.get(i) ?? "";
            content[i].input = json ? parseEvent(json) : {};
          }
          break;
        }
        case "message_delta":
          Object.assign(message, event.delta as Record<string, unknown>);
          mergeUsage((message.usage ??= {}), event.usage as Record<string, unknown>);
          break;
        case "error":
          streamError = event.error;
          break;
      }
    };

    for (;;) {
      const { done, value } = await reader.read();
      resetSilence();
      if (value) buffer += decoder.decode(value, { stream: true });
      let cut: number;
      while ((cut = buffer.indexOf("\n\n")) !== -1) {
        const raw = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        const dataLine = raw.split("\n").find((l) => l.startsWith("data:"));
        if (dataLine) handle(parseEvent(dataLine.slice(5).trim()));
      }
      if (done) break;
    }

    // An error mid-answer: keep the request ID, but not the retry advice, which belongs to the
    // successful reply that started the stream, not to this error (decision 6.29 retries it).
    if (streamError) {
      const requestId = res.headers.get("request-id") ?? undefined;
      return { ok: false, status: 502, data: { error: streamError }, ...(requestId ? { requestId } : {}) };
    }
    return { ok: true, status: res.status, data: message };
  } catch (err) {
    // A timeout surfaces as its own TimeoutError, whatever the connection threw when it was cut.
    const reason = controller.signal.aborted ? controller.signal.reason : err;
    controller.abort(); // closes the connection if it's still open (e.g. after an unreadable event)
    throw reason;
  } finally {
    clearTimeout(totalTimer);
    clearTimeout(idleTimer);
  }
}

// Whether an error reply is worth one retry, following Anthropic's own rules (its client
// libraries apply the same ones; https://platform.claude.com/docs/en/api/errors):
// - a spend-cap 429 (error_code enforced_spend_limit_reached) keeps failing until access resumes:
//   never retried;
// - otherwise Anthropic's x-should-retry header, when present, decides;
// - otherwise: request timeout (408), conflict (409), rate limit (429), and server faults (5xx,
//   including 529 overloaded). Anything else in the 4xx range (a malformed request, a missing
//   key, a spend limit we set ourselves, which comes back as a 400) fails the same way every time.
// We also retry an error event mid-answer (reported as 502), which Anthropic's libraries don't:
// our retry throws away whatever that try had started (decision 6.29).
function isSpendCap(res: AiResponse): boolean {
  const error = (res.data as { error?: { details?: { error_code?: unknown } }; details?: { error_code?: unknown } }) ?? {};
  const code = error.error?.details?.error_code ?? error.details?.error_code;
  return code === "enforced_spend_limit_reached";
}

function isTemporaryFailure(res: AiResponse): boolean {
  if (res.ok || isSpendCap(res)) return false;
  if (res.retryAdvice?.retry !== undefined) return res.retryAdvice.retry;
  return res.status === 408 || res.status === 409 || res.status === 429 || res.status >= 500;
}

export const anthropicProvider: AiProvider = {
  id: "anthropic",
  missingConfig: () => (process.env.ANTHROPIC_API_KEY ? null : MISSING_KEY),
  send,
  stream,
  isTemporaryFailure,
};
