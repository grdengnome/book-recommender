// Length overflow never fails a request (decision 8.8), checked where the engine calls the
// shortening step (lib/engine/recommend.ts), not just in shortenFields itself. The offline
// harness makes every card's hook too long; its fake model answers the shortening call with
// something unusable, so the shortening fails. The reader must still get three picks, the
// original hook must be kept, exactly one shortening call is made, and nothing is rerun.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeOptions, LONG_HOOK, run } from "./support/offlineEngine";

test("a card field over its limit, with a failed shortening, still returns three picks with the original text", async () => {
  fakeOptions.longHook = true;
  try {
    const { status, responseText, requests } = await run({ ENGINE_SELECTION: undefined });
    assert.equal(status, 200, responseText.slice(0, 300));
    const { picks } = JSON.parse(responseText);
    assert.equal(picks.length, 3);
    for (const p of picks) assert.equal(p.hook, LONG_HOOK, "the original hook is kept when shortening fails");

    const modelBodies = requests.filter((r) => new URL(r.url).hostname === "api.anthropic.com").map((r) => r.body ?? "");
    const shortenings = modelBodies.filter((b) => b.includes("Shorten each piece of text below"));
    assert.equal(shortenings.length, 1, "one shortening call per request, never one per field or a retry");
    const selections = modelBodies.filter((b) => b.includes('"tools"') && JSON.parse(b).messages.length === 1);
    assert.equal(selections.length, 1, "length overflow never reruns the generation");
  } finally {
    fakeOptions.longHook = false;
  }
});
