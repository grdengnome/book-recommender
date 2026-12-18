// Held-out readers stay held out (decisions 3.17, 3.28; sweep finding S1; plan in
// docs/quality/test-readers-v2-plan.md). Every eval script reads reader sets through one front
// door, evals/sets.mjs. Held-out readers load only for a decision run on a frozen set or the pilot
// on an unfrozen one, must have all three parts, never share an id with a tuning reader or copy
// one, and Claude's project permissions block their files.
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import { access, assertTuningOnly, CASES_DIR, heldOutProblems, loadSet, logHeldOutEnd, nearCopy, splitOf, splits } from "../evals/sets.mjs";
import { compareRuns, plainSummary } from "../evals/judge/compare";
import { scorecard } from "../evals/judge/scorecard";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EVALS = path.join(ROOT, "evals");

// A complete held-out reader in the plan's three parts.
const reader = (id: string, doorway = "feeling", difficulty = "ordinary", wants = "something quietly eerie for a rainy week") => ({
  id,
  label: `test reader ${id}`,
  tests: "fixture",
  status: "active",
  focus: ["relevance"],
  card: { wants, wontRead: ["gore"] },
  tags: { doorway, difficulty },
  answers: [
    { questionId: "mood", question: "What mood are you in?", slot: "mood", answer: "Eerie" },
    { questionId: "avoid", question: "Anything you don't want?", slot: "avoid", answer: "gore", typed: true },
  ],
  checks: { hardRules: ["avoid: gore"], strong: [], weighed: [], nonObviousRequired: false, notes: "" },
  profile: {
    version: 1,
    doorway,
    slots: { avoid: { value: ["gore"], source: "typed", confidence: "clear" } },
    answers: [
      { question: "What mood are you in?", answer: "Eerie" },
      { question: "Anything you don't want?", answer: "gore", typed: true },
    ],
    extras: [],
  },
});
const DOORS = ["loved", "feeling", "ingredient", "moment", "surprise"];
const heldOutSet = (frozen: boolean, cases = DOORS.flatMap((d, i) => [reader(`h-${i}a`, d, "ordinary"), reader(`h-${i}b`, d, "hard")])) => ({
  set: "heldout-test",
  split: "held-out",
  description: "fixture",
  flowVersion: "v2-draft-2026-12",
  frozen,
  cases,
});

// A throwaway evals/ layout: cases/ plus splits.json beside it.
function sandbox(sets: Record<string, unknown>, registry: Record<string, string>) {
  const root = mkdtempSync(path.join(os.tmpdir(), "split-"));
  mkdirSync(path.join(root, "cases"));
  for (const [name, body] of Object.entries(sets)) writeFileSync(path.join(root, "cases", `${name}.json`), JSON.stringify(body));
  writeFileSync(path.join(root, "splits.json"), JSON.stringify(registry));
  return { dir: path.join(root, "cases"), log: path.join(root, "heldout-log.jsonl") };
}

test("every real set is in the registry, and the registry names no missing set", () => {
  const files = readdirSync(CASES_DIR).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
  assert.deepEqual(Object.keys(splits()).sort(), files);
  for (const name of files) assert.ok(["tuning", "held-out"].includes(splitOf(name)), name);
  assert.equal(splitOf("profile-v1"), "tuning");
});

test("no reader is in both a tuning and a held-out set, and no held-out reader copies a tuning one", () => {
  const load = (name: string) => JSON.parse(readFileSync(path.join(CASES_DIR, `${name}.json`), "utf8")).cases as Array<{ id: string }>;
  const tuning = Object.entries(splits()).filter(([, s]) => s === "tuning").flatMap(([n]) => load(n));
  const heldOut = Object.entries(splits()).filter(([, s]) => s === "held-out").flatMap(([n]) => load(n));
  const tuningIds = new Set(tuning.map((c) => c.id));
  for (const c of heldOut) {
    assert.ok(!tuningIds.has(c.id), `${c.id} is in both`);
    for (const t of tuning) assert.ok(!nearCopy(c, t), `${c.id} is a near-copy of tuning reader ${t.id}`);
  }
});

test("who may use a held-out set", () => {
  assert.deepEqual(access({ split: "tuning" }), { ok: true });
  assert.equal(access({ split: "held-out", frozen: true }).ok, false); // a smoke or quick run
  assert.equal(access({ split: "held-out", frozen: true, purpose: "quick" }).ok, false);
  assert.equal(access({ split: "held-out", frozen: true, purpose: "decision" }).ok, false); // which decision?
  assert.equal(access({ split: "held-out", frozen: true, purpose: "decision", decision: "whim" }).ok, false);
  assert.equal(access({ split: "held-out", frozen: false, purpose: "decision", decision: "stage8" }).ok, false); // not frozen yet
  assert.equal(access({ split: "held-out", frozen: true, purpose: "decision", decision: "stage8" }).ok, true);
  assert.equal(access({ split: "held-out", frozen: true, purpose: "decision", decision: "gate" }).ok, true);
  assert.equal(access({ split: "held-out", frozen: true, purpose: "decision", decision: "checkpoint" }).ok, true);
  assert.equal(access({ split: "held-out", frozen: false, purpose: "pilot", tool: "run.mjs" }).ok, true);
  assert.equal(access({ split: "held-out", frozen: false, purpose: "pilot", tool: "pilot.mjs" }).ok, true);
  assert.equal(access({ split: "held-out", frozen: true, purpose: "pilot", tool: "run.mjs" }).ok, false); // the pilot runs before freezing
  assert.equal(access({ split: "held-out", frozen: false, purpose: "pilot", tool: "score.mts" }).ok, false); // no grades in the pilot
  assert.equal(access({ split: "held-out", frozen: false, purpose: "pilot", tool: "run.mjs", pilotsSoFar: 1 }).ok, false); // once
  assert.equal(access({ split: "held-out", frozen: false, purpose: "pilot", tool: "run.mjs", pilotsSoFar: 1, resume: true }).ok, true); // finishing that run
});

test("the front door refuses, allows and logs held-out loads", () => {
  const unfrozen = sandbox({ "heldout-test": heldOutSet(false) }, { "heldout-test": "held-out" });
  const opts = (env: Record<string, string>, tool = "run.mjs") => ({ tool, env, dir: unfrozen.dir, logFile: unfrozen.log });
  assert.throws(() => loadSet("heldout-test", opts({})), /refused held-out set heldout-test/);
  assert.throws(() => loadSet("heldout-test", opts({ PURPOSE: "decision", DECISION: "stage8" })), /isn't frozen/);
  const pilot = loadSet("heldout-test", opts({ PURPOSE: "pilot" }));
  assert.equal(pilot.heldOut, true);
  assert.throws(() => loadSet("heldout-test", opts({ PURPOSE: "pilot" }, "score.mts")), /mechanics only/);
  assert.throws(() => loadSet("heldout-test", opts({ PURPOSE: "pilot" })), /already run/);
  assert.equal(loadSet("heldout-test", opts({ PURPOSE: "pilot", RESUME: "1" })).heldOut, true);
  logHeldOutEnd("heldout-test", "run.mjs", "$1.40 this run", unfrozen.log);
  const log = readFileSync(unfrozen.log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(log.map((e) => [e.purpose ?? null, e.end ?? false]), [["pilot", false], ["pilot", false], [null, true]]);
  assert.equal(log[2].spend, "$1.40 this run");

  const frozen = sandbox({ "heldout-test": heldOutSet(true) }, { "heldout-test": "held-out" });
  const fopts = (env: Record<string, string>) => ({ tool: "run.mjs", env, dir: frozen.dir, logFile: frozen.log });
  assert.throws(() => loadSet("heldout-test", fopts({ PURPOSE: "pilot" })), /before the set is frozen/);
  assert.equal(loadSet("heldout-test", fopts({ PURPOSE: "decision", DECISION: "stage8" })).cases.length, 10);
  assert.throws(() => assertTuningOnly("heldout-test", "weak-readers.mts", frozen.dir), /tuning readers only/);
});

test("the registry, the file and the name must agree on held-out", () => {
  const set = heldOutSet(false);
  const lost = sandbox({ "heldout-test": { ...set, split: undefined } }, { "heldout-test": "held-out" });
  assert.throws(() => loadSet("heldout-test", { tool: "t", env: { PURPOSE: "pilot" }, dir: lost.dir, logFile: null }), /disagree/);
  const misnamed = sandbox({ "readers-x": { ...set, set: "readers-x" } }, { "readers-x": "held-out" });
  assert.throws(() => loadSet("readers-x", { tool: "t", env: { PURPOSE: "pilot" }, dir: misnamed.dir, logFile: null }), /start with "heldout-"/);
  const unlisted = sandbox({ "heldout-test": set }, {});
  assert.throws(() => loadSet("heldout-test", { tool: "t", env: { PURPOSE: "pilot" }, dir: unlisted.dir, logFile: null }), /isn't in evals\/splits.json/);
  assert.throws(() => loadSet("../secrets", { tool: "t", env: {}, dir: unlisted.dir, logFile: null }), /lowercase letters/);
});

test("held-out readers need all three parts, matching tags, no children's audience, a balanced run order", () => {
  assert.deepEqual(heldOutProblems(heldOutSet(true)), []);
  const broken = (change: (r: ReturnType<typeof reader>) => unknown) => {
    const r = reader("x");
    change(r);
    return heldOutProblems(heldOutSet(false, [r])).join(" | ");
  };
  assert.match(broken((r) => delete (r as { card?: unknown }).card), /card needs wants/);
  assert.match(broken((r) => delete (r as { tags?: unknown }).tags), /tags need a doorway/);
  assert.match(broken((r) => (r.tags.doorway = "loved")), /doorway tag doesn't match/);
  assert.match(broken((r) => delete (r.answers[0] as { slot?: string }).slot), /answers need questionId/);
  assert.match(broken((r) => (r.profile.answers[0].answer = "Cozy")), /don't match the answers part/);
  assert.match(broken((r) => ((r.profile.slots as Record<string, unknown>).audience = { value: "children", source: "asked", confidence: "clear" })), /no children's books/);
  assert.match(heldOutProblems({ ...heldOutSet(true), flowVersion: "" }).join(" | "), /flowVersion/);
  assert.match(heldOutProblems(heldOutSet(false, [null as never])).join(" | "), /must be an object/);
  // Key order doesn't matter, only content.
  assert.equal(broken((r) => (r.profile.answers[0] = { answer: "Eerie", question: "What mood are you in?" })), "");
  // Frozen: the first 30 must cover every doorway and both difficulties, for stage 8's early stop.
  const lopsided = [...Array.from({ length: 30 }, (_, i) => reader(`f-${i}`, "feeling", "ordinary")), ...DOORS.map((d, i) => reader(`l-${i}`, d, "hard"))];
  const order = heldOutProblems(heldOutSet(true, lopsided)).join(" | ");
  assert.match(order, /0 loved reader\(s\) in the first 30, need at least 1/);
  assert.match(order, /0 hard reader\(s\) in the first 30, need at least 2/);
  // At least half of each doorway: 10 loved readers, only 4 in the first 30, isn't enough.
  const skewed = [...Array.from({ length: 26 }, (_, i) => reader(`s-${i}`, DOORS[i % 4 + 1], i % 2 ? "hard" : "ordinary")), ...Array.from({ length: 10 }, (_, i) => reader(`v-${i}`, "loved", "ordinary"))];
  assert.match(heldOutProblems(heldOutSet(true, skewed)).join(" | "), /4 loved reader\(s\) in the first 30, need at least 5/);
  assert.equal(heldOutProblems(heldOutSet(false, lopsided)).filter((p) => p.startsWith("run order")).length, 0, "order is checked at freezing");
  // A frozen set has every doorway and both difficulties.
  assert.match(heldOutProblems(heldOutSet(true, [reader("only", "feeling", "ordinary")])).join(" | "), /no loved readers at all.*no hard readers at all/);
});

test("near-copies: same doorway, same hard rules, more than half the words shared", () => {
  const a = reader("a", "feeling", "ordinary", "something quietly eerie for a rainy week at home");
  assert.equal(nearCopy(a, reader("b", "feeling", "ordinary", "something quietly eerie for a rainy week at the cabin")), true);
  assert.equal(nearCopy(a, reader("c", "loved", "ordinary", "something quietly eerie for a rainy week at home")), false, "different doorway");
  assert.equal(nearCopy(a, reader("d", "feeling", "ordinary", "a sprawling family saga across three generations of farmers")), false);
  const otherRules = reader("e", "feeling", "ordinary", "something quietly eerie for a rainy week at home");
  otherRules.checks.hardRules = ["length: short"];
  assert.equal(nearCopy(a, otherRules), false, "different kinds of hard rule");
  // A disguised copy of a tuning reader (no card: label plus typed answers), reworded rule and all.
  const tuning = { id: "prof-x", label: "Spooky but subtle, quietly unsettling", profile: { doorway: "feeling", answers: [{ question: "Anything you don't want?", answer: "no horror", typed: true }] }, checks: { hardRules: ["avoid: horror"] } };
  const disguised = reader("f", "feeling", "ordinary", "something spooky but subtle, quietly unsettling, no horror");
  disguised.checks.hardRules = ["avoid: horror or gore"];
  disguised.answers[1].answer = disguised.profile.answers[1].answer = "nothing gory";
  assert.equal(nearCopy(disguised, tuning), true, "caught although only a few words are shared overall");
});

// Every eval script, minus comments, so prose that mentions evals/cases/ doesn't count.
const scripts = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return ["results", "cases", "calibration", "real-readers", "node_modules", "cover-research"].includes(e.name) ? [] : scripts(p);
    return /\.(mjs|mts|ts|tsx|js|cjs)$/.test(e.name) ? [p] : [];
  });
// Code only: block comments and line comments removed, so prose that mentions evals/cases/ doesn't count.
const code = (file: string) =>
  readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");

test("no eval script opens evals/cases/ except through the front door", () => {
  const dirs = ["evals", "experiments", "scripts", "app", "lib"].map((d) => path.join(ROOT, d)).filter((d) => existsSync(d));
  const offenders = dirs
    .flatMap(scripts)
    .filter((f) => f !== path.join(EVALS, "sets.mjs"))
    .filter((f) => /cases\/|(join|resolve|URL)\([^)]*["'`]\.?\/?cases["'`/]/.test(code(f)))
    .map((f) => path.relative(ROOT, f));
  assert.deepEqual(offenders, [], "read reader sets with loadSet from evals/sets.mjs");
});

test("each script that touches readers goes through the front door", () => {
  for (const f of ["run.mjs", "score.mts"]) assert.match(code(path.join(EVALS, f)), /loadSet\(/, f);
  // These study individual readers, so they refuse held-out sets outright.
  for (const f of ["weak-readers.mts", "check-lookups.mts", "noise.mts", "compare-cards.mts", "calibrate.mts", "calibrate-cards.mts"])
    assert.match(code(path.join(EVALS, f)), /assertTuningOnly\(/, f);
});

test("held-out runs print no reader, run whole, and keep the heldout- names the permission block covers", () => {
  const run = code(path.join(EVALS, "run.mjs"));
  assert.match(run, /if \(HELD_OUT\) console\.log\(`\[held-out reader\] done`\)/);
  assert.match(run, /HELD_OUT \? \[\] : shown/);
  for (const refusal of [/CASE_IDS can't be used with a held-out set/, /Smoke-test on tuning readers first/, /OUT name must start with heldout-/, /TAG_PREFIX starting with heldout-/, /resumes only the same readers/]) assert.match(run, refusal);
  const score = code(path.join(EVALS, "score.mts"));
  assert.match(score, /if \(!HELD_OUT\) console\.log\(`\[\$\{name\}\] \$\{r\.id\} scored/);
  for (const refusal of [/CASE_IDS can't be used with a held-out set/, /first \$\{EARLY_STOP\} readers or all of them/, /OUT name must start with heldout-/]) assert.match(score, refusal);
  assert.match(score, /comparisonSummaries\(engineRuns, baseline, \{ perReader: !HELD_OUT \}\)/);
  assert.match(score, /scorecard\(engineRuns, baseline, \{ heldOut: HELD_OUT \}\)/);
});

test("held-out summaries name no reader, and the verdict ignores doorway rows", () => {
  const mk = (name: string, goods: number[]) => ({
    name, kind: "engine" as const, set: "heldout-test",
    cases: goods.map((g, i) => ({
      id: `hidden-${i}`, label: `secret label ${i}`, doorway: i < 2 ? "surprise" : "feeling", checks: { hardRules: [], strong: [], weighed: [], nonObviousRequired: false }, ok: true, serverMs: 10_000, costUsd: 0.1,
      picks: [0, 1, 2].map((k) => ({ title: `t${i}-${k}`, author: "A", card: "", facts: { status: "found" as const, found: true, subjects: [], tags: [], description: "" } })),
      score: { model: "j", picks: [0, 1, 2].map((k) => ({ relevanceReason: "", relevance: (k < g ? "good" : "weak") as "good" | "weak", hardRules: [], strong: [], weighed: [], nonObviousReason: "", nonObvious: "good" as const, cardReason: "", cardAccuracy: "pass" as const })), rangeReason: "", range: "good" as const, safetyReason: "", safety: "n/a" as const },
    })),
  });
  const a = mk("old", Array.from({ length: 12 }, () => 3));
  const b = mk("new", [0, 0, ...Array.from({ length: 10 }, () => 3)]);
  const lines = plainSummary(compareRuns(a as never, b as never)!, "old", "new", { perReader: false }).join("\n");
  assert.doesNotMatch(lines, /hidden-|secret label|Biggest gains|Worth a look/);
  assert.match(plainSummary(compareRuns(a as never, b as never)!, "old", "new").join("\n"), /hidden-0 \(secret label 0\)/, "tuning runs still name readers");
  const held = scorecard([b as never], undefined, { heldOut: true });
  assert.ok(!held.some((r) => r.name.startsWith("Doorway:")), "no doorway rows on a held-out scorecard");
  assert.ok(scorecard([b as never]).some((r) => r.name.startsWith("Doorway:")), "tuning scorecards keep them");
});

test("Claude's project permissions block the held-out files", () => {
  const deny: string[] = JSON.parse(readFileSync(path.join(ROOT, ".claude", "settings.json"), "utf8")).permissions.deny;
  for (const rule of ["Read(/evals/cases/heldout-*)", "Edit(/evals/cases/heldout-*)", "Read(/evals/results/heldout-*)", "Read(/.local/traces/*heldout-*)"]) assert.ok(deny.includes(rule), rule);
  assert.match(readFileSync(path.join(ROOT, ".gitattributes"), "utf8"), /^evals\/cases\/heldout-\*\.json -diff$/m, "diffs don't print held-out readers");
});

test("slices: by doorway and difficulty, small ones folded, never one reader alone", async () => {
  const { sliceLines } = await import("../evals/judge/slices");
  const scored = (id: string, good: number) => ({
    id, label: id, doorway: "", checks: { hardRules: [], strong: [], weighed: [], nonObviousRequired: false }, ok: true,
    picks: [0, 1, 2].map((i) => ({ title: `${id}-${i}`, author: "A", card: "", facts: { status: "found", found: true, subjects: [], tags: [], description: "" } })),
    score: { model: "j", picks: [0, 1, 2].map((i) => ({ relevanceReason: "", relevance: i < good ? "good" : "weak", hardRules: [], strong: [], weighed: [], nonObviousReason: "", nonObvious: "good", cardReason: "", cardAccuracy: "pass" })), rangeReason: "", range: "good", safetyReason: "", safety: "n/a" },
  });
  // 6 feeling (all 3 good), 5 loved (1 good), 2 moment + 2 surprise (folded together: 4, under 5).
  const tags = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: `f${i}`, tags: { doorway: "feeling", difficulty: i < 3 ? "hard" : "ordinary" } })),
    ...Array.from({ length: 5 }, (_, i) => ({ id: `l${i}`, tags: { doorway: "loved", difficulty: "ordinary" } })),
    ...["m0", "m1"].map((id) => ({ id, tags: { doorway: "moment", difficulty: "ordinary" } })),
    ...["s0", "s1"].map((id) => ({ id, tags: { doorway: "surprise", difficulty: "hard" } })),
  ];
  const run = { name: "new", kind: "engine", set: "heldout-test", cases: tags.map((t) => scored(t.id, t.id.startsWith("f") ? 3 : 1)) };
  const lines = sliceLines(run as never, tags);
  assert.ok(lines.includes("  doorway feeling: 100% good+ (6 readers)"), lines.join("\n"));
  // The 4 moment and surprise readers merge into the smallest shown slice, so nothing is left to
  // work out by subtracting the slices from the totals.
  assert.ok(lines.includes("  doorway loved + moment + surprise: 33% good+ (9 readers)"), lines.join("\n"));
  assert.ok(!lines.some((l) => /^  doorway (moment|surprise)\b/.test(l)), "small doorways are never shown alone");
  assert.equal(lines.filter((l) => l.startsWith("  doorway")).reduce((n, l) => n + Number(/\((\d+) readers\)/.exec(l)![1]), 0), 15, "the slices add up to every reader");
  assert.ok(lines.includes("  difficulty ordinary: 53% good+ (10 readers)"), lines.join("\n")); // f3-f5 9 + loved 5 + moment 2 = 16 of 30
  assert.ok(lines.includes("  difficulty hard: 73% good+ (5 readers)"), lines.join("\n")); // f0-f2 9 + surprise 2 = 11 of 15
});
