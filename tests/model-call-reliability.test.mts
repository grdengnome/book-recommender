// Model-call reliability (decision 6.29; baseline review findings 1 and 2, Nov 23). A streamed
// model call that drops, stalls, sends something unreadable or reports a temporary failure is
// retried once, keeping the searches already done; one the service rejects as wrong isn't.
// A failure that remains ends in the clean { error: { code, message } } body, and so does any
// unexpected failure inside our own code (the route's safety net). Runs offline: the shared
// harness's fake Anthropic replies take the faults listed in streamFaults.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, run, streamFaults, type StreamFault } from "./support/offlineEngine";
import { anthropicProvider } from "@/lib/ai/anthropic";
import { streamModelWithRetry } from "@/lib/ai/gateway";

const golden = JSON.parse(readFileSync(path.join(ROOT, "tests", "golden", "engine-requests.json"), "utf8"));
const streamedCalls = (requests: Array<{ url: string; body: string | null }>) =>
  requests.filter((r) => r.url.startsWith("https://api.anthropic.com/") && JSON.parse(r.body!).stream).length;
// Today's engine streams two calls for the standard case: the search turn and the final answer.
const NORMAL_STREAMED_CALLS = 2;

// Version C runs only for a taste profile, so its test uses a real reader from the readiness set.
const CASES = JSON.parse(readFileSync(path.join(ROOT, "evals/cases/profile-v1.json"), "utf8")).cases;
const PROFILE_READER = { profile: CASES.find((c: { id: string }) => c.id === "prof-01").profile, evalTag: "reliability" };

async function runWith(
  faults: Array<StreamFault | null>,
  env: Record<string, string | undefined> = {},
  body?: Record<string, unknown>,
) {
  streamFaults.length = 0;
  streamFaults.push(...faults);
  try {
    const result = await run({ ENGINE_SELECTION: undefined, ...env }, body);
    return { ...result, body: JSON.parse(result.responseText), leftover: streamFaults.length };
  } finally {
    streamFaults.length = 0;
  }
}

for (const fault of ["drop", "garbled", "errorEvent", "overloaded"] as const) {
  test(`a temporary failure (${fault}) in the search turn is retried once and the reader still gets picks`, async () => {
    const r = await runWith([fault]);
    assert.equal(r.status, 200, r.responseText);
    // Not the saved answer's exact books: during the retry's pause the parallel Hardcover
    // fetch finishes, so the retried search sees a fuller pool. That's correct behaviour.
    assert.equal(r.body.picks.length, 3);
    assert.equal(streamedCalls(r.requests), NORMAL_STREAMED_CALLS + 1);
  });
}

test("a drop in the final answer is retried, and picks from the failed try are thrown away", async () => {
  const r = await runWith([null, "drop"]);
  assert.equal(r.status, 200, r.responseText);
  assert.deepEqual(r.body, golden.response.body);
  assert.equal(r.body.picks.length, 3);
});

test("a failure that happens again on the retry ends in the clean error body", async () => {
  const r = await runWith(["drop", "drop"]);
  assert.equal(r.status, 502);
  assert.deepEqual(r.body, { error: { code: "upstream_error", message: "The recommendation service is unavailable. Please try again." } });
  assert.equal(streamedCalls(r.requests), 2);
});

test("a request the service rejects as wrong is not retried", async () => {
  const r = await runWith(["rejected"]);
  assert.equal(r.status, 502);
  assert.equal(r.body.error.code, "upstream_error");
  assert.equal(streamedCalls(r.requests), 1);
});

test("version C's final choice is retried the same way", async () => {
  // C streams the search turn, the shortlist answer, then the final choice.
  const normal = await runWith([], { ENGINE_SELECTION: "shortlist" }, PROFILE_READER);
  const r = await runWith([null, null, "drop"], { ENGINE_SELECTION: "shortlist" }, PROFILE_READER);
  assert.equal(normal.status, 200, normal.responseText);
  assert.equal(streamedCalls(normal.requests), 3);
  assert.equal(r.status, 200, r.responseText);
  assert.equal(r.leftover, 0);
  assert.equal(streamedCalls(r.requests), 4);
  // The failed try's picks are dropped: the answer is exactly what an unfailed run gives.
  assert.deepEqual(r.body, normal.body);
});

test("no retry when too little of the request's time is left", async () => {
  streamFaults.length = 0;
  streamFaults.push("drop");
  let tries = 0;
  const body = { model: "claude-sonnet-5", max_tokens: 10, stream: true, tools: [], messages: [{ role: "user", content: "x" }] };
  const result = await streamModelWithRetry(body, () => { tries++; return undefined; }, { canRetry: () => false });
  streamFaults.length = 0;
  assert.equal(tries, 1);
  assert.equal(result.response, null);
  assert.equal(result.failures.length, 1);
});

const STREAM_BODY = { model: "claude-sonnet-5", max_tokens: 10, stream: true, tools: [], messages: [{ role: "user", content: "x" }] };

test("a stream that goes silent is cut off by the silence limit", { timeout: 5_000 }, async () => {
  streamFaults.length = 0;
  streamFaults.push("stall");
  const started = performance.now();
  await assert.rejects(anthropicProvider.stream(STREAM_BODY, undefined, { idleTimeoutMs: 100 }), (err: Error) => {
    assert.equal(err.name, "TimeoutError");
    assert.match(err.message, /sent nothing for 100ms/);
    return true;
  });
  assert.ok(performance.now() - started < 2_000);
});

test("a stream is cut off by the total limit even if no silence limit is set", { timeout: 5_000 }, async () => {
  streamFaults.length = 0;
  streamFaults.push("stall");
  await assert.rejects(anthropicProvider.stream(STREAM_BODY, undefined, { timeoutMs: 100 }), (err: Error) => {
    assert.equal(err.name, "TimeoutError");
    assert.match(err.message, /took longer than 100ms/);
    return true;
  });
});

test("an unreadable stream fails with a plain error that quotes nothing from the stream", async () => {
  streamFaults.length = 0;
  streamFaults.push("garbled");
  await assert.rejects(anthropicProvider.stream(STREAM_BODY), /^Error: Anthropic stream sent an unreadable event$/);
});

test("an unexpected failure in our own code still gets the clean error body", async () => {
  const { POST } = await import(pathToFileURL(path.join(ROOT, "app/api/recommend/route.ts")).href);
  const realError = console.error;
  console.error = () => {};
  try {
    // A request object that throws where nothing expects it: stands in for any bug.
    const broken = { json: () => { throw new Error("secret internal detail"); } };
    const res = await POST(broken);
    assert.equal(res.status, 500);
    const text = await res.text();
    assert.deepEqual(JSON.parse(text), { error: { code: "internal_error", message: "Something went wrong on our side. Please try again." } });
    assert.doesNotMatch(text, /secret internal detail/);
  } finally {
    console.error = realError;
  }
});
