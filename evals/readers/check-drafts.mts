// Runs the drafting checks on a batch of held-out drafts (plan checks 1–6; docs/quality/test-readers-v2-plan.md).
// Free: no model calls. The drafts live in evals/drafts/<set>/:
//   grid.json            the quota grid, one row per reader, in run order (check 1)
//   readers*.json        { readers: [...] }: drafted readers in the three parts, one file per drafting agent (checks 2, 4, 6)
//   blind/<model>.json   [{ id, answersKey, doorway, slots }]: profiles written blind from the answers alone,
//                        by a model other than the reader's drafter (check 3)
//   verdicts.json        [{ id, slot, ours, blind, same, why }]: a third agent's reading of free-text slots (check 3)
//   planted-readers.json { readers: [...] }: readers planted with flaws, mixed in unannounced (check 5)
//   planted-key.json     { ids: [...] }: which those were, read only after the checks have flagged
//   planted-caught.json  written when every planted reader was caught, so the record outlives their removal
// Settings: SET=heldout-v1 (the drafts folder), BATCH=pilot or all (default pilot). BLIND_INPUT=1 writes
// blind-input/for-<model>.json instead: each reader's answers alone, for a model that didn't draft it.
//   node --import ./tests/support/resolve.mts evals/readers/check-drafts.mts
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadSet } from "../sets.mjs";
import { blindInput, blindSummary, compareBlind, flaggedIds, mergeCaught, gridMismatches, gridProblems, loadQuestions, nearCopies, plantedMissed, readerProblems, voiceProblems, type BlindProfile, type GridRow, type Reader, type Verdict } from "./kit";

const SET = process.env.SET || "heldout-v1";
const PLANTED = 3; // plan step 4: three planted flaws
const BATCH = process.env.BATCH || "pilot";
if (!/^heldout-[a-z0-9-]+$/.test(SET)) throw new Error("SET names a held-out drafts folder, e.g. heldout-v1");
if (!["pilot", "all"].includes(BATCH)) throw new Error("BATCH is pilot or all");
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "drafts", SET);
const read = <T,>(name: string, fallback: T): T => (existsSync(path.join(DIR, name)) ? JSON.parse(readFileSync(path.join(DIR, name), "utf8")) : fallback);

export interface DraftReport {
  ok: boolean;
  lines: string[];
  readers: Reader[];
}

export function checkDrafts(): DraftReport {
  if (!existsSync(path.join(DIR, "grid.json"))) throw new Error(`No drafts for ${SET} (evals/drafts/${SET}/grid.json): they're removed once a set is frozen`);
  const grid = read<{ flowVersion: string; rows: GridRow[] }>("grid.json", { flowVersion: "", rows: [] });
  const rows = BATCH === "pilot" ? grid.rows.filter((r) => r.batch === "pilot") : grid.rows;
  const questions = loadQuestions(grid.flowVersion);
  // Every readers*.json file (one per drafting agent), in grid (run) order.
  const order = (id: string) => (grid.rows.findIndex((r) => r.id === id) + grid.rows.length + 1) % (grid.rows.length + 1);
  const drafted = readdirSync(DIR)
    .filter((f) => /^readers.*\.json$/.test(f))
    .flatMap((f) => read<{ readers: Reader[] }>(f, { readers: [] }).readers)
    .sort((a, b) => order(a.id) - order(b.id));
  const planted = read<{ readers: Reader[] }>("planted-readers.json", { readers: [] }).readers;
  const all = [...drafted, ...planted];
  const lines: string[] = [];
  let ok = true;
  const section = (title: string, problems: string[]) => {
    lines.push(`${problems.length ? "FAIL" : "pass"}  ${title}${problems.length ? ` (${problems.length})` : ""}`);
    for (const p of problems) lines.push(`      - ${p}`);
    if (problems.length) ok = false;
  };

  // Check 1: the grid holds every quota, and every reader is what its row promised.
  section("1. quota grid", gridProblems(grid.rows));
  const missing = rows.filter((r) => !drafted.some((d) => d.id === r.id)).map((r) => `${r.id} isn't drafted yet`);
  const extra = drafted.filter((d) => !rows.some((r) => r.id === d.id)).map((d) => `${d.id} isn't in this batch's grid`);
  section("1. drafts match their grid rows", [...missing, ...extra, ...drafted.flatMap((d) => {
      const row = rows.find((r) => r.id === d.id);
      return row ? gridMismatches(d, row) : [];
    }),
  ]);

  // Check 2: valid profile, brief renders, answers fit the questions, checks match and are backed.
  const perReader = new Map(all.map((r) => [r.id, readerProblems(r, questions)]));
  section("2. profiles, answers and checks agree", [...perReader.values()].flat());

  // Check 3: the blind reading, by a model other than the drafter (file name: blind/<model>.json).
  const blindDir = path.join(DIR, "blind");
  const blind: Array<BlindProfile & { model: string }> = existsSync(blindDir)
    ? readdirSync(blindDir)
        .filter((f) => f.endsWith(".json") && f !== "pairs-to-judge.json")
        .flatMap((f) => (JSON.parse(readFileSync(path.join(blindDir, f), "utf8")) as BlindProfile[]).map((b) => ({ ...b, model: f.slice(0, -5) })))
    : [];
  const blindProblems: string[] = [];
  for (const r of all) {
    const readings = blind.filter((b) => b.id === r.id);
    if (readings.length > 1) blindProblems.push(`${r.id} has ${readings.length} blind readings; keep one`);
    const drafter = grid.rows.find((g) => g.id === r.id)?.drafter;
    if (drafter && readings.some((b) => b.model === drafter)) blindProblems.push(`${r.id} was read blind by its own drafting model (${drafter})`);
  }
  const verdicts = read<Verdict[]>("verdicts.json", []);
  const results = all.filter((r) => blind.some((b) => b.id === r.id)).map((r) => compareBlind(r, blind.find((b) => b.id === r.id)!, verdicts));
  const unread = all.filter((r) => !blind.some((b) => b.id === r.id)).map((r) => `${r.id} has no blind reading yet`);
  const pairs = results.flatMap((r) => r.needsVerdict);
  if (pairs.length) writeFileSync(path.join(blindDir, "pairs-to-judge.json"), JSON.stringify(pairs, null, 1));
  const sum = blindSummary(results);
  const blindFail = [
    ...blindProblems,
    ...unread,
    ...(pairs.length ? [`${pairs.length} free-text slot(s) need a third agent's verdict (blind/pairs-to-judge.json)`] : []),
    ...sum.failing.map((r) => `${r.id}: ${r.agreed}/${r.compared} agree${r.mustMatchMisses.length ? `; must match: ${r.mustMatchMisses.join("; ")}` : ""}${r.disagreements.length ? `; differ: ${r.disagreements.join("; ")}` : ""}`),
    ...(results.length && sum.share < 0.75 ? [`overall ${sum.agreed}/${sum.compared} agree, under 3 in 4`] : []),
  ];
  section(`3. blind reading (${sum.agreed}/${sum.compared} slots agree, ${Math.round(sum.share * 100)}%; free text ${sum.freeAgreed}/${sum.freeCompared})`, blindFail);

  // Check 4: near-copies within the drafts and of the 21 tuning readers.
  const tuning = loadSet("profile-v1", { tool: "check-drafts.mts" }).cases;
  const copies = nearCopies(all, tuning);
  section("4. no near-copies", copies.map((c) => c.message));

  // Check 5: every planted reader is caught by checks 2–4. The key is read only now.
  // A catch is a real problem found, never a pending verdict or a stale reading.
  const failingIds = flaggedIds(perReader, results, copies);
  // Once caught, the planted readers are removed; planted-caught.json keeps the record (needed to freeze).
  const key = read<{ ids: string[] } | null>("planted-key.json", null);
  const caught = read<{ ids: string[] } | null>("planted-caught.json", null);
  if (planted.length && key) {
    const missed = plantedMissed(failingIds, key.ids);
    const plantedIds = planted.map((r) => r.id).sort();
    if (JSON.stringify([...key.ids].sort()) !== JSON.stringify(plantedIds)) missed.push(`only the key's ids: it must name exactly the planted readers (${plantedIds.join(", ")})`);
    if (key.ids.length < PLANTED) missed.push(`only ${key.ids.length} planted; the plan plants ${PLANTED}`);
    section(`5. planted flaws caught (${key.ids.length - missed.length}/${key.ids.length})`, missed.map((m) => (m.startsWith("only") ? m.replace(/^only the key's ids: /, "") : `${m} was planted and not caught`)));
    // The record keeps every round's catches, so a later round never erases an earlier one.
    if (!missed.length) writeFileSync(path.join(DIR, "planted-caught.json"), JSON.stringify({ ids: mergeCaught(caught?.ids, key.ids), at: new Date().toISOString() }, null, 1));
    lines.push(`      (planted readers are expected to fail checks 2–4 above; remove them and planted-key.json once caught)`);
    ok = false;
  } else if (planted.length) section("5. planted flaws", ["planted readers but no planted-key.json"]);
  else if (caught && caught.ids.length >= PLANTED) lines.push(`pass  5. planted flaws caught earlier (${caught.ids.length}/${caught.ids.length}, planted-caught.json)`);
  else section("5. planted flaws", [`none caught yet: plant ${PLANTED} (plan step 4)`]);

  // Check 6: one shared voice (drafted readers only; planted ones are removed).
  section("6. readers don't share one voice", voiceProblems(drafted));
  return { ok: ok && drafted.length > 0, lines, readers: drafted };
}

/** Answers-only inputs for the blind readers: each reader goes to a drafting model that didn't write it. */
function writeBlindInputs() {
  const grid = read<{ rows: GridRow[] }>("grid.json", { rows: [] });
  const models = [...new Set(grid.rows.map((r) => r.drafter))];
  const readers = [...readdirSync(DIR).filter((f) => /^readers.*\.json$/.test(f)), "planted-readers.json"].flatMap((f) => read<{ readers: Reader[] }>(f, { readers: [] }).readers);
  const out = path.join(DIR, "blind-input");
  mkdirSync(out, { recursive: true });
  for (const m of models) {
    const mine = readers.filter((r) => (grid.rows.find((g) => g.id === r.id)?.drafter ?? models[0]) !== m);
    writeFileSync(path.join(out, `for-${m}.json`), JSON.stringify(blindInput(mine), null, 1));
    console.log(`blind-input/for-${m}.json: ${mine.length} readers`);
  }
}

if (import.meta.url === `file://${process.argv[1]}` && process.env.BLIND_INPUT === "1") writeBlindInputs();
else if (import.meta.url === `file://${process.argv[1]}`) {
  const { ok, lines } = checkDrafts();
  console.log(`Drafts ${SET}, batch ${BATCH}\n${lines.join("\n")}\n\n${ok ? "All checks pass." : "Not ready: fix the drafts, not the checks."}`);
  process.exitCode = ok ? 0 : 1;
}
