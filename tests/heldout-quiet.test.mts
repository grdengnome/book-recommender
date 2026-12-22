// Held-out readers stay sealed in the dev server's output (decision 3.28; lib/trace/heldOutQuiet.ts).
// The same offline request runs twice through the whole engine: with a tuning tag the server log
// names its books, and with a held-out tag it names none, while the answer is identical.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { CASE_1, seedRandom, traceDir } from "./support/offlineEngine";
import { recommend } from "@/lib/engine/recommend";
import { renderParagraph } from "@/lib/engine/profile/renderBrief";
import { bookLog, isHeldOutTag, quietDetail, withHeldOutQuiet } from "@/lib/trace/heldOutQuiet";

// The harness runs the engine in its own scratch folder; the search log lives in its .local/.
const QUERY_LOG = path.join(traceDir, "..", "query-log.json");

async function runLogged(evalTag: string) {
  const lines: string[] = [];
  const realLog = console.log, realError = console.error, realWarn = console.warn;
  console.log = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
  console.error = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
  console.warn = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
  const before = existsSync(QUERY_LOG) ? readFileSync(QUERY_LOG, "utf8") : "";
  seedRandom(20261017);
  try {
    const result = await recommend({ tasteDescription: renderParagraph(CASE_1), evalTag });
    const after = existsSync(QUERY_LOG) ? readFileSync(QUERY_LOG, "utf8") : "";
    return { result, log: lines.join("\n"), searchLog: after.slice(before.length) };
  } finally {
    console.log = realLog;
    console.error = realError;
    console.warn = realWarn;
  }
}

test("a held-out request's books and searches stay out of the server log and the search log", async () => {
  const tuning = await runLogged("trace-check-case-1");
  const heldOut = await runLogged("heldout-pilot-ho-01");
  const titles = (tuning.result.body as { picks: Array<{ title: string }> }).picks.map((p) => p.title);
  assert.equal(titles.length, 3);
  // The tuning request names its books, so the check below can fail.
  for (const t of titles) assert.ok(tuning.log.includes(t), `tuning log should name "${t}"`);
  assert.ok(tuning.searchLog.includes("trace-check-case-1"), "tuning searches are logged");
  // The held-out request returns the same answer and names none of them, in either log.
  assert.deepEqual(heldOut.result, tuning.result);
  for (const t of titles) assert.ok(!heldOut.log.includes(t), `held-out log names "${t}"`);
  assert.equal(heldOut.searchLog, "", "held-out searches aren't logged");
});

test("only heldout- tags are quiet, and only inside their own request", () => {
  for (const tag of ["heldout-pilot-ho-01", "heldout-v1"]) assert.equal(isHeldOutTag(tag), true, tag);
  for (const tag of [null, undefined, "", "smoke-pilot-prof-01", "pilot-heldout-x", "HELDOUT-x"]) assert.equal(isHeldOutTag(tag), false, String(tag));
  const lines: string[] = [];
  const realLog = console.log;
  console.log = (line: string) => void lines.push(line);
  try {
    withHeldOutQuiet("heldout-x", () => bookLog("hidden"));
    withHeldOutQuiet("tuning-x", () => bookLog("shown"));
    bookLog("outside");
  } finally {
    console.log = realLog;
  }
  assert.deepEqual(lines, ["shown", "outside"]);
});

test("a rejected attempt's detail, which can quote a card, is withheld for held-out requests", () => {
  const detail = `pick 2: card writing failed: Unexpected token 'T', "The Name o"... is not valid JSON`;
  assert.equal(withHeldOutQuiet("tuning-x", () => quietDetail(detail)), detail);
  assert.doesNotMatch(withHeldOutQuiet("heldout-x", () => quietDetail(detail)), /Name o|pick 2/);
  // The engine's rejection line goes through it, and prints no other detail.
  const engine = readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "lib", "engine", "recommend.ts"), "utf8");
  assert.match(engine, /ATTEMPT REJECTED[^\n]*\$\{quietDetail\(generation\.detail\)\}/);
  assert.doesNotMatch(engine, /\$\{generation\.detail\}/);
});
