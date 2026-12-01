// Length overflow never fails a request (decision 8.8): a card field over its ceiling gets one
// shortening call, and if that call fails or its answer breaks the rules, the original text is
// kept. shortenFields must never throw and must never hand back text it couldn't vouch for.
// Offline: the model call is answered by a stubbed fetch, with a fake key.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ModelPick } from "@/lib/engine/picks/pickSchema";
import type { OverLimitField } from "@/lib/engine/picks/validatePicks";

process.env.ANTHROPIC_API_KEY = "sk-ant-FAKE-offline-length-overflow-000000";
const { shortenFields } = await import("@/lib/engine/cards/shortenFields");
const { LENGTH_CEILINGS } = await import("@/lib/engine/picks/validatePicks");

const LONG_HOOK =
  "A quiet, restrained novel about a butler looking back on a life of service, duty and the unspoken feelings he never let himself say aloud";
assert.ok(LONG_HOOK.length > LENGTH_CEILINGS.hook, "the fixture must be over the hook ceiling");

function pick(): ModelPick {
  return { hook: LONG_HOOK, why: "short why", angleHeading: "Heading", angleText: "short text" } as unknown as ModelPick;
}
const OVER: OverLimitField[] = [{ index: 0, field: "hook" } as OverLimitField];

function modelReply(text: string): Response {
  const body = { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ fields: [{ id: "0", text }] }) }] };
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

async function withFetch<T>(stub: typeof fetch, run: () => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  globalThis.fetch = stub;
  try {
    return await run();
  } finally {
    globalThis.fetch = real;
  }
}

test("a failed shortening call keeps the original text and doesn't throw", async () => {
  const result = await withFetch(
    async () => {
      throw new TypeError("network down");
    },
    () => shortenFields([pick()], OVER),
  );
  assert.equal(result.picks[0].hook, LONG_HOOK);
  assert.equal(result.results[0].status, "kept");
  assert.ok(result.error, "the failure is reported, not hidden");
});

test("a provider error keeps the original text", async () => {
  const result = await withFetch(
    async () => new Response(JSON.stringify({ error: { type: "api_error" } }), { status: 500 }),
    () => shortenFields([pick()], OVER),
  );
  assert.equal(result.picks[0].hook, LONG_HOOK);
  assert.equal(result.results[0].status, "kept");
});

test("a shortening that adds new words is refused and the original kept", async () => {
  const result = await withFetch(
    async () => modelReply("A thrilling bestseller about a heroic butler"),
    () => shortenFields([pick()], OVER),
  );
  assert.equal(result.picks[0].hook, LONG_HOOK);
  assert.match(result.results[0].reason, /added words/);
});

test("a shortening still over the ceiling is refused and the original kept", async () => {
  const result = await withFetch(
    async () => modelReply(LONG_HOOK),
    () => shortenFields([pick()], OVER),
  );
  assert.equal(result.picks[0].hook, LONG_HOOK);
  assert.match(result.results[0].reason, /ceiling/);
});

test("a faithful shortening within the ceiling is used", async () => {
  const short = "A quiet, restrained novel about a butler looking back on a life of service";
  const result = await withFetch(
    async () => modelReply(short),
    () => shortenFields([pick()], OVER),
  );
  assert.equal(result.picks[0].hook, short);
  assert.equal(result.results[0].status, "shortened");
});
