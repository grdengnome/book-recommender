// Comparing two runs (sweep S2; decisions 3.15, 3.20): the per-reader split, the 90% range from
// resampling readers, and the plain-words summary. The range is only useful if it's honest, so the
// outside check runs here, free and with known answers:
// - same vs same: two runs drawn from the same quality must have a range that includes zero about
//   90% of the time (that's what "90%" promises);
// - a planted 15-point gain must read as real; a planted 3-point gain as "can't tell yet";
// - Grim's Dec 5 replay (79% vs 81%, one regraded pick) must read as "can't tell yet".
import { test } from "node:test";
import assert from "node:assert/strict";
import { compareLine, compareRuns, comparisonSummaries, plainSummary, rangeOf, seeded, type ReaderResult } from "../evals/judge/compare";
import { scorecard, type ScoredCase, type ScoredRun } from "../evals/judge/scorecard";
import type { Grade, PickScore } from "../evals/judge/judge";

const facts = { status: "found" as const, found: true, subjects: [], tags: [], description: "" };
const pickScore = (relevance: Grade): PickScore => ({
  relevanceReason: "", relevance, hardRules: [], strong: [], weighed: [], nonObviousReason: "", nonObvious: "good", cardReason: "", cardAccuracy: "pass",
});
// A reader with `good` of their 3 picks rated good+.
const reader = (id: string, good: number, over: Partial<ScoredCase> = {}): ScoredCase => {
  const grades: Grade[] = [0, 1, 2].map((i) => (i < good ? "good" : "weak"));
  return {
    id, label: `reader ${id}`, doorway: "feeling", checks: { hardRules: [], strong: [], weighed: [], nonObviousRequired: false }, ok: true, serverMs: 15_000, costUsd: 0.08,
    picks: grades.map((_, i) => ({ title: `${id} book ${i}`, author: "A", card: "", facts })),
    score: { model: "judge", picks: grades.map(pickScore), rangeReason: "", range: "good", safetyReason: "", safety: "n/a" },
    ...over,
  };
};
const run = (goods: number[], name: string, kind: ScoredRun["kind"] = "engine"): ScoredRun => ({ name, kind, set: "t", cases: goods.map((g, i) => reader(`r${i + 1}`, g)) });
// Moves `ups` readers up one good pick and `downs` readers down one, choosing readers who can move.
function shift(a: number[], ups: number, downs: number): number[] {
  const out = [...a];
  for (let i = 0; i < out.length && ups > 0; i++) if (out[i] < 3) { out[i]++; ups--; }
  for (let i = out.length - 1; i >= 0 && downs > 0; i--) if (out[i] > 0 && out[i] === a[i]) { out[i]--; downs--; }
  return out;
}
const results = (a: number[], b: number[]): ReaderResult[] => a.map((g, i) => ({ id: `r${i}`, label: "", goodA: g, goodB: b[i], picksA: 3, picksB: 3 }));

// 21 readers, 50 of 63 picks good+ (79%): Grim's Dec 5 replay, before.
const BEFORE = [2, 3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 3, 2, 2, 2, 3];

test("same vs same: the 90% range includes zero about 90% of the time (outside check)", () => {
  // 600 simulated pairs of runs from one engine: each reader has their own chance of a good pick,
  // and both runs draw from it independently, the way a rerun and a regrading do.
  const random = seeded(7);
  const pairs = 600;
  let covered = 0;
  for (let p = 0; p < pairs; p++) {
    const chance = Array.from({ length: 21 }, () => 0.5 + 0.45 * random());
    const draw = () => chance.map((c) => [0, 1, 2].filter(() => random() < c).length);
    const { low, high } = rangeOf(results(draw(), draw()), 2_000, 1 + p);
    if (low <= 0 && high >= 0) covered++;
  }
  const rate = covered / pairs;
  assert.ok(rate >= 0.84 && rate <= 0.96, `the range held zero in ${(100 * rate).toFixed(1)}% of same-vs-same pairs; a 90% range should be near 90%`);
});

test("planted: a 15-point gain reads as real; a 3-point gain as can't tell (outside check)", () => {
  // Real runs move both ways: these are net gains made of ups and downs.
  const a = BEFORE;
  const plus15 = shift(a, 12, 2); // net +10 of 63 picks: about 16 points
  const plus3 = shift(a, 6, 4); // net +2 of 63 picks: about 3 points
  const big = compareRuns(run(a, "old"), run(plus15, "new"))!;
  const small = compareRuns(run(a, "old"), run(plus3, "new"))!;
  assert.ok(big.diff >= 14, `planted gain is ${big.diff.toFixed(1)} points`);
  assert.equal(big.verdict, "real gain", compareLine(big));
  assert.ok(small.diff > 0 && small.diff < 5, `planted gain is ${small.diff.toFixed(1)} points`);
  assert.equal(small.verdict, "can't tell yet", compareLine(small));
  // And a drop is a drop.
  assert.equal(compareRuns(run(plus15, "new"), run(a, "old"))!.verdict, "real drop");
});

test("Grim's Dec 5 replay, 79% vs 81% from one regraded pick, reads as can't tell", () => {
  const after = BEFORE.map((g, i) => (i === 16 ? g : i === 17 ? g + 1 : g));
  const c = compareRuns(run(BEFORE, "replay-before"), run(after, "replay-after"))!;
  assert.equal(Math.round(c.pctA), 79);
  assert.equal(Math.round(c.pctB), 81);
  assert.deepEqual([c.better, c.worse, c.same], [1, 0, 20]);
  assert.equal(c.verdict, "can't tell yet");
});

test("the same grades always give the same range", () => {
  const a = results(BEFORE, BEFORE.map((g, i) => (i % 4 === 0 ? Math.min(3, g + 1) : g)));
  assert.deepEqual(rangeOf(a), rangeOf(a));
});

test("only readers both runs scored are compared", () => {
  const a = run([2, 2, 2], "a");
  const b = run([3, 3, 3], "b");
  b.cases[2] = { ...b.cases[2], score: null, judgeError: "timeout" };
  a.cases[1] = { ...a.cases[1], id: "someone-else" };
  const c = compareRuns(a, b)!;
  assert.deepEqual(c.readers.map((r) => r.id), ["r1"]);
  assert.equal(compareRuns(run([2], "a"), { ...run([2], "b"), cases: [] }), null);
});

test("the scorecard shows the comparison as Tracked, never deciding the verdict", () => {
  const rows = scorecard([run(BEFORE, "old"), run(BEFORE.map((g, i) => (i < 12 ? Math.min(3, g + 1) : g)), "new")]);
  const row = rows.find((r) => r.name === "Compared with old")!;
  assert.equal(row.group, "Tracked");
  assert.deepEqual(row.pass, [null, null]);
  assert.equal(row.values[0], "(the run compared against)");
  assert.match(row.values[1], /^\d+ better · \d+ worse · \d+ same · \+\d+ points \(90% range [+-]?\d+ to [+-]?\d+\) · real gain$/);
  // One run alone gets no comparison row.
  assert.equal(scorecard([run(BEFORE, "old")]).find((r) => r.name.startsWith("Compared with")), undefined);
});

test("the plain-Claude row shows its split and range next to the exact difference", () => {
  const engine = run(BEFORE, "engine");
  const plain = run(BEFORE.map((g) => Math.max(0, g - 1)), "plain", "baseline");
  const row = scorecard([engine], plain).find((r) => r.name === "Beats plain Claude on relevance")!;
  assert.match(row.values[0], /· \d+ better, \d+ worse, \d+ same · 90% range \+\d+ to \+\d+$/);
});

test("the plain-words summary says what happened without statistics words", () => {
  const c = compareRuns(run(BEFORE, "old"), run(BEFORE.map((g, i) => (i === 0 ? 3 : i === 1 ? 2 : g)), "new"))!;
  const lines = plainSummary(c, "old engine", "new engine");
  assert.equal(lines[0], "old engine vs new engine · 21 readers");
  assert.equal(lines[1], "- new engine did better for 1 readers, worse for 1, and the same for 19.");
  assert.match(lines[2], /^- Good picks overall: new engine 79% · old engine 79% \(0 points\)\.$/);
  assert.match(lines[3], /^- Is that a real difference\? Not yet clear: a different group of 21 readers could show anything from -?\+?\d+ to \+\d+ points\.$/);
  assert.equal(lines[4], "- Biggest gains: r1 (reader r1): 2 → 3 good picks.");
  assert.equal(lines[5], "- Worth a look: r2 (reader r2): 3 → 2 good picks.");
  assert.doesNotMatch(lines.join(" "), /bootstrap|resampl|confidence|percentile|p-value/i);
});

test("summaries: each later run against the first, and each run against plain Claude", () => {
  const a = run(BEFORE, "run1");
  const b = run(BEFORE, "run2");
  const plain = run(BEFORE, "plain", "baseline");
  const heads = comparisonSummaries([a, b], plain).map((s) => s[0]);
  assert.deepEqual(heads, ["run1 vs run2 · 21 readers", "plain Claude vs run1 · 21 readers", "plain Claude vs run2 · 21 readers"]);
  assert.deepEqual(comparisonSummaries([a]), []);
});
