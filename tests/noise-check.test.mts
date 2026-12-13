// The noise check (D3c; docs/quality/d3c-noise-plan.md). Its numbers size stage 8, so the outside
// check here proves the sizing works with a known answer: when a true 10-point drop is planted and
// the readers-needed formula sets the reader count, the range we report (compare.ts) catches the
// drop about 80% of the time, as promised. Also: the spread, the split between judge and engine,
// repeated grades, books in common, and the soundness checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compareRuns, seeded } from "../evals/judge/compare";
import { noiseReport, overlap, readerDiffs, readersNeeded, sameGradeShare, spread, Z } from "../evals/judge/noise";
import type { ScoredCase, ScoredRun } from "../evals/judge/scorecard";
import type { Grade, PickScore } from "../evals/judge/judge";

const facts = { status: "found" as const, found: true, subjects: [], tags: [], description: "" };
const pickScore = (relevance: Grade): PickScore => ({
  relevanceReason: "", relevance, hardRules: [], strong: [], weighed: [], nonObviousReason: "", nonObvious: "good", cardReason: "", cardAccuracy: "pass",
});
const reader = (id: string, grades: Grade[], titles = grades.map((_, i) => `${id} book ${i}`)): ScoredCase => ({
  id, label: id, doorway: "feeling", checks: { hardRules: [], strong: [], weighed: [], nonObviousRequired: false }, ok: true,
  picks: titles.map((title) => ({ title, author: "A", card: "", facts })),
  score: { model: "judge", picks: grades.map(pickScore), rangeReason: "", range: "good", safetyReason: "", safety: "n/a" },
});
const run = (name: string, cases: ScoredCase[], kind: ScoredRun["kind"] = "engine"): ScoredRun => ({ name, kind, set: "t", cases });
const goods = (k: number): Grade[] => [0, 1, 2].map((i) => (i < k ? "good" : "weak"));

test("spread and readers needed match hand-worked numbers", () => {
  assert.equal(spread([5]), 0);
  assert.equal(spread([0, 0, 0]), 0);
  assert.ok(Math.abs(spread([-10, 10]) - Math.sqrt(200)) < 1e-9);
  // A 40-point spread needs (2.80 × 40 / 10)² ≈ 125.6, so 126 readers.
  assert.ok(Math.abs(Z - 2.801585) < 1e-6);
  assert.equal(readersNeeded(40), 126);
  assert.equal(readersNeeded(0), 0);
});

test("the readers-needed formula, with our range, catches a planted 10-point drop about 80% of the time", () => {
  // Each pick is good with chance 0.8 in run A and 0.7 in run B: a true 10-point drop. The spread
  // of one reader's difference is 100 × √(3 × (0.8·0.2 + 0.7·0.3)) / 3 ≈ 35 points.
  const sd = (100 * Math.sqrt(3 * (0.8 * 0.2 + 0.7 * 0.3))) / 3;
  const n = readersNeeded(sd);
  assert.ok(n > 80 && n < 110, `expected about 97 readers, got ${n}`);
  const random = seeded(7);
  const draw = (p: number): Grade[] => [0, 1, 2].map(() => (random() < p ? "good" : "weak"));
  const trials = 200;
  let caught = 0;
  for (let t = 0; t < trials; t++) {
    const ids = Array.from({ length: n }, (_, i) => `r${i}`);
    const a = run("A", ids.map((id) => reader(id, draw(0.8))));
    const b = run("B", ids.map((id) => reader(id, draw(0.7))));
    if (compareRuns(a, b, 1000, 1000 + t)!.verdict === "real drop") caught++;
  }
  const power = caught / trials;
  assert.ok(power > 0.65 && power < 0.92, `caught ${caught} of ${trials} (${power}); the formula promises about 80%`);
});

test("the split: a regrade that changes nothing is all engine; one that moves like B is all judge", () => {
  const a = run("A", [reader("r1", goods(3)), reader("r2", goods(1)), reader("r3", goods(2)), reader("r4", goods(0))]);
  const b = run("B", [reader("r1", goods(1)), reader("r2", goods(2)), reader("r3", goods(2)), reader("r4", goods(1))]);
  const quiet = noiseReport(a, b, a)!;
  assert.equal(quiet.judge.share, 0);
  assert.equal(quiet.neededGradedTwice, quiet.total.needed);
  assert.deepEqual(quiet.grades, { same: 12, total: 12 });
  // A regrade on the same books that moves exactly as much as B did: the judge explains all of it.
  const loud = run("A again", [reader("r1", goods(1), a.cases[0].picks.map((p) => p.title)), reader("r2", goods(2), a.cases[1].picks.map((p) => p.title)), reader("r3", goods(2), a.cases[2].picks.map((p) => p.title)), reader("r4", goods(1), a.cases[3].picks.map((p) => p.title))]);
  const all = noiseReport(a, b, loud)!;
  assert.equal(all.judge.share, 1);
  assert.ok(all.neededGradedTwice < all.total.needed);
  assert.equal(all.grades.total, 12);
  assert.ok(all.grades.same < 12);
});

test("readerDiffs reads each reader's share, so a reader with fewer picks compares fairly", () => {
  const a = run("A", [reader("r1", ["good", "good"])]); // 2 picks, both good: 100%
  const b = run("B", [reader("r1", goods(2))]); // 2 of 3: 67%
  const d = readerDiffs(compareRuns(a, b)!);
  assert.ok(Math.abs(d[0] - -100 / 3) < 1e-9);
});

test("books in common and same-grade counts only match the same books", () => {
  const a = run("A", [reader("r1", goods(2), ["Kindred", "Piranesi", "Stoner"])]);
  const b = run("B", [reader("r1", goods(2), ["kindred!", "The Hearing Trumpet", "Stoner"])]);
  assert.deepEqual(overlap(a, b), [2]);
  // Only the same book in the same place counts as a second grade of one pick (a true regrade keeps
  // titles exactly), so different books aren't read as the judge disagreeing with itself.
  assert.deepEqual(sameGradeShare(a, b), { same: 1, total: 1 });
});

test("soundness flags read whether each range includes zero, and plain Claude is sized too", () => {
  const ids = Array.from({ length: 12 }, (_, i) => `r${i}`);
  const a = run("A", ids.map((id) => reader(id, goods(2))));
  const same = run("B", ids.map((id) => reader(id, goods(2))));
  const base = run("plain Claude", ids.map((id, i) => reader(id, goods(i % 2 ? 1 : 2))), "baseline");
  const ok = noiseReport(a, same, a, base)!;
  assert.deepEqual(ok.soundness, { sameVsSame: true, judgeAlone: true });
  // Hand-worked: each run leads plain Claude by 0 for half the readers and by 33⅓ for the other half;
  // pooled over both runs (24 values) the spread is √(24 × (16⅔)² ÷ 23) ≈ 17.0, so
  // (2.80 × 17.0 ÷ 10)² ≈ 22.8, rounded up to 23.
  assert.ok(ok.plain);
  assert.ok(Math.abs(ok.plain.sd - Math.sqrt((24 * (50 / 3) ** 2) / 23)) < 1e-9);
  assert.equal(ok.plain.needed, 23);
  // A planted drop in B: the same-vs-same check must fail, so nobody sizes from broken numbers.
  const dropped = run("B", ids.map((id) => reader(id, goods(0))));
  assert.equal(noiseReport(a, dropped, a)!.soundness.sameVsSame, false);
});
