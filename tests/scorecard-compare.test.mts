// Comparing two runs (sweep S2; decisions 3.15, 3.20): the per-reader split, the 95% range from
// resampling readers, and the plain-words summary. The range is only useful if it's honest, so the
// outside check runs here, free and with known answers:
// - same vs same: two runs drawn from the same quality must have a range that includes zero about
//   95% of the time (that's what "95%" promises), with each reader's picks rising and falling
//   together so resampling single picks would fail;
// - a planted 15-point gain must read as real; a planted 3-point gain as "can't tell yet";
// - Grim's Dec 5 replay (79% vs 81%, one regraded pick) must read as "can't tell yet".
import { test } from "node:test";
import assert from "node:assert/strict";
import { compareLine, compareRuns, comparisonSummaries, cut, HIGH_Q, LOW_Q, luckOf, plainSummary, rangeOf, seeded, splitAndRange, type ReaderResult } from "../evals/judge/compare";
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

test("same vs same: the 95% range includes zero about 95% of the time (outside check)", () => {
  // 1,500 simulated pairs of runs from one engine. Each reader has their own chance of a good pick,
  // and on each run that chance shifts up or down for all three of their picks together (one brief,
  // one good or bad day), the way a rerun and a regrading behave. That shared shift is what makes
  // resampling whole readers necessary: resampling single picks would come out too narrow and fail
  // here. The band (93–97%) is about ±3.5 times the simulation's own error at 1,500 pairs, tight
  // enough to catch a 90% range or a 99% one sold as 95% (PR #68 review).
  const random = seeded(7);
  const pairs = 1_500;
  let covered = 0;
  for (let p = 0; p < pairs; p++) {
    const chance = Array.from({ length: 21 }, () => 0.45 + 0.4 * random());
    const draw = () => chance.map((c) => {
      const today = Math.min(0.98, Math.max(0.02, c + (random() - 0.5) * 0.5));
      return [0, 1, 2].filter(() => random() < today).length;
    });
    const { low, high } = rangeOf(results(draw(), draw()), 2_000, 1 + p);
    if (low <= 0 && high >= 0) covered++;
  }
  const rate = covered / pairs;
  assert.ok(rate >= 0.93 && rate <= 0.97, `the range held zero in ${(100 * rate).toFixed(1)}% of same-vs-same pairs; a 95% range should be near 95%`);
});

test("the range is the middle 95%: cut at 2.5% and 97.5%", () => {
  const sorted = Float64Array.from({ length: 10_000 }, (_, i) => i);
  assert.equal(cut(sorted, LOW_Q), 250);
  assert.equal(cut(sorted, HIGH_Q), 9749);
});

test("with fewer than 10 shared readers, no range or verdict is claimed (PR #68 review)", () => {
  const c = compareRuns(run([2, 2, 2], "old"), run([3, 3, 3], "new"))!;
  assert.equal(c.verdict, "too few readers to tell");
  assert.match(compareLine(c), /\(3 readers, under 10: no range\) · too few readers to tell$/);
  assert.match(plainSummary(c, "old", "new")[3], /Too few readers to tell: only 3 were scored in both, and at least 10 are needed/);
  assert.equal(compareRuns(run(BEFORE.slice(0, 10), "a"), run(BEFORE.slice(0, 10).map((g) => Math.min(3, g + 1)), "b"))!.verdict, "real gain", "10 is enough");
});

test("better or worse goes by each reader's share of good picks, not the count", () => {
  const a = run([2], "a");
  a.cases[0] = { ...a.cases[0], score: { ...a.cases[0].score!, picks: a.cases[0].score!.picks.slice(0, 2).map(() => pickScore("good")) } }; // 2 of 2
  const b = run([2], "b"); // 2 of 3
  const c = compareRuns(a, b)!;
  assert.deepEqual([c.better, c.worse, c.same], [0, 1, 0]);
});

test("planted: a 15-point gain reads as real; a 3-point gain as can't tell (outside check)", () => {
  // Real runs move both ways: these are net gains made of ups and downs.
  const a = BEFORE;
  const plus15 = shift(a, 12, 2); // net +10 of 63 picks: about 16 points ("15-point" in the docs)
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
  assert.match(row.values[1], /^\d+ better · \d+ worse · \d+ same · \+\d+ points \(95% range [+-]?\d+ to [+-]?\d+\) · real gain$/);
  // One run alone gets no comparison row.
  assert.equal(scorecard([run(BEFORE, "old")]).find((r) => r.name.startsWith("Compared with")), undefined);
});

test("the plain-Claude row shows its split and range next to the exact difference", () => {
  const engine = run(BEFORE, "engine");
  const plain = run(BEFORE.map((g) => Math.max(0, g - 1)), "plain", "baseline");
  const row = scorecard([engine], plain).find((r) => r.name === "Beats plain Claude on relevance")!;
  assert.match(row.values[0], /· \d+ better, \d+ worse, \d+ same · 95% range \+\d+ to \+\d+$/);
});

test("the plain-words summary says what happened without statistics words", () => {
  const c = compareRuns(run(BEFORE, "old"), run(BEFORE.map((g, i) => (i === 0 ? 3 : i === 1 ? 2 : g)), "new"))!;
  const lines = plainSummary(c, "old engine", "new engine");
  assert.equal(lines[0], "old engine vs new engine · 21 readers");
  assert.equal(lines[1], "- new engine did better for 1 readers, worse for 1, and the same for 19.");
  assert.match(lines[2], /^- Good picks overall: new engine 79% · old engine 79% \(0 points\)\.$/);
  assert.match(lines[3], /^- Is that a real difference\? Not yet clear: a different group of 21 readers would most likely land somewhere between -?\+?\d+ and \+\d+ points\.$/);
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

// The luck check and the fragile flag (decision 3.27). D3c's first regrade (Dec 13): the same
// books regraded, 4 readers moved down one pick each and nobody moved up, and the resampled range
// called it a real drop. It was luck (the planned rerun read −3, range −11 to +5). The verdict
// stays as the range says, but it must be flagged fragile.

const ups = (n: number, size = 1 / 3) => Array.from({ length: n }, () => size);
const downs = (n: number, size = 1 / 3) => Array.from({ length: n }, () => -size);

test("luck: hand-worked coin-flip odds for the splits in the plan", () => {
  assert.equal(luckOf([]), 1);
  assert.equal(luckOf([0, 0, 0]), 1);
  assert.equal(luckOf(downs(4)), 2 / 16); // D3c: about 1 time in 8
  assert.equal(luckOf(downs(5)), 2 / 32); // still above 1 in 20
  assert.equal(luckOf(downs(6)), 2 / 64); // the first all-one-way split under 1 in 20
  assert.equal(luckOf([...ups(8), ...downs(1)]), 20 / 512);
  assert.equal(luckOf([...ups(10), ...downs(2)]), (2 * (66 + 12 + 1)) / 4096);
  assert.equal(luckOf([...ups(12), ...downs(6)]), (2 * 31180) / 262144); // about 1 in 4: not clear
  // Size counts: one reader up by all 3 picks against three down by one is a perfect tie.
  assert.equal(luckOf([1, ...downs(3)]), 1);
  // Above 20 changed readers it samples; 30 against 10 is about 0.2% exactly.
  const sampled = luckOf([...ups(30), ...downs(10)]);
  assert.ok(sampled > 0 && sampled < 0.01, `sampled ${sampled}`);
  assert.ok(Math.abs(luckOf([...ups(14), ...downs(14)]) - 1) < 0.02, "an even split is luck's favourite");
});

test("D3c's false alarm: 4 readers down one pick each is a real drop, flagged fragile", () => {
  const after = BEFORE.map((g, i) => (i < 4 ? g - 1 : g));
  const c = compareRuns(run(BEFORE, "A"), run(after, "regrade"))!;
  assert.equal(c.verdict, "real drop", compareLine(c)); // the range alone, as on Dec 13
  assert.equal(c.changed, 4);
  assert.equal(c.luck, 1 / 8);
  assert.equal(c.fragile, true);
  assert.match(compareLine(c), /real drop \(fragile: only 4 readers changed, and luck gives a split like this about 1 time in 8; not yet clear: regrade only if a decision depends on it\)$/);
  assert.match(splitAndRange(c), / · fragile$/);
  const line = plainSummary(c, "A", "regrade")[3];
  assert.match(line, /Fragile: the 95% range clears zero, but only 4 of 21 readers changed \(0 better, 4 worse\).*about 1 time in 8\. Count it as not yet clear; regrade once only if a decision depends on it\.$/);
  assert.doesNotMatch(line, /Probably real/, "a fragile result mustn't also claim 'less than 1 time in 20'");
});

test("a clear change isn't fragile, and neither is a can't-tell", () => {
  const plus15 = shift(BEFORE, 12, 2);
  const big = compareRuns(run(BEFORE, "old"), run(plus15, "new"))!;
  assert.equal(big.verdict, "real gain");
  assert.equal(big.fragile, false, compareLine(big));
  assert.doesNotMatch(compareLine(big), /fragile/);
  const small = compareRuns(run(BEFORE, "old"), run(shift(BEFORE, 6, 4), "new"))!;
  assert.equal(small.verdict, "can't tell yet");
  assert.equal(small.fragile, false);
});

test("nothing changed, few readers moving: unflagged false alarms stay rare (outside check)", () => {
  // 1,200 simulated pairs where nothing changed: 21 readers whose picks are good with chance 0.8,
  // each grade flipping with chance 0.05 on either reading, so only a handful of readers move: the
  // case where the resampled range runs narrow. In the Dec 14 simulation the range alone called
  // about 7% of these "real"; with the flag, about 1% were real and unflagged. If the flag broke,
  // the unflagged rate would be the range's ~7% and this would fail.
  const random = seeded(31);
  const pairs = 1_200;
  let unflagged = 0;
  for (let p = 0; p < pairs; p++) {
    const truth = Array.from({ length: 21 }, () => [0, 1, 2].map(() => random() < 0.8));
    const read = () => truth.map((picks) => picks.filter((g) => (random() < 0.05 ? !g : g)).length);
    const c = compareRuns(run(read(), "a"), run(read(), "b"), 1_000, 1 + p)!;
    if ((c.verdict === "real gain" || c.verdict === "real drop") && !c.fragile) unflagged++;
  }
  const rate = unflagged / pairs;
  assert.ok(rate <= 0.035, `${(100 * rate).toFixed(1)}% of nothing-changed pairs were called real without a flag`);
});
