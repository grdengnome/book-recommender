// The noise check's report (D3c; plan in docs/quality/d3c-noise-plan.md). Free: reads three scored
// files from evals/results/ and prints how much scores move by luck, where it comes from, and how
// many readers stage 8 needs to catch the 10-point margin (decision 3.25).
//
//   A=d3c-a-scored.json B=d3c-b-scored.json REGRADE=d3c-a-regrade-scored.json \
//     node --import ./tests/support/resolve.mts evals/noise.mts
//
// A: run A scored as usual with plain Claude (BASELINE=1). B: run B scored with NO_CACHE=1.
// REGRADE: run A scored again with NO_CACHE=1. Each file's first engine run is used; plain Claude
// comes from A's file.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { noiseReport, MARGIN } from "./judge/noise";
import { compareLine } from "./judge/compare";
import type { ScoredRun } from "./judge/scorecard";
import { assertTuningOnly } from "./sets.mjs";

const RESULTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "results");
const need = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error(`Set ${name} to a scored file in evals/results/ (see the top of evals/noise.mts)`);
  return JSON.parse(readFileSync(path.join(RESULTS, v), "utf8")) as { engineRuns: ScoredRun[]; baseline?: ScoredRun };
};
const fa = need("A");
const fb = need("B");
const fr = need("REGRADE");
for (const f of [fa, fb, fr]) assertTuningOnly(f.engineRuns[0].set, "noise.mts");
const r = noiseReport(fa.engineRuns[0], fb.engineRuns[0], fr.engineRuns[0], fa.baseline);
if (!r) throw new Error("The files share no scored readers");

const unscored = (f: { engineRuns: ScoredRun[] }) => f.engineRuns[0].cases.filter((c) => !c.score).length;
const missing = unscored(fa) + unscored(fb) + unscored(fr);
const n = (x: number) => Math.round(x);
const pct = (x: number) => `${Math.round(100 * x)}%`;
const ok = (b: boolean) => (b ? "✓ includes zero" : "✗ does not include zero: don't size from these numbers; find the cause and rerun once");
const dist = [0, 1, 2, 3].map((k) => `${k} same: ${r.overlap.filter((o) => o === k).length}`).join(" · ");

console.log(`\nNoise check (D3c) · ${r.sameVsSame.readers.length} readers · margin ${MARGIN} points`);
if (missing) console.log(`⚠ ${missing} reader scorings are unscored. Rerun only the scoring that stopped, with the same command. A or B as usual remembers its answers so far; a NO_CACHE scoring pays again for every reader. Never rescore A after the regrade: the regrade replaces A's remembered grades.`);
console.log(`\nAre the measurements sound? (pass marks, set before running)`);
console.log(`  Same engine twice, A vs B: ${compareLine(r.sameVsSame)} · ${ok(r.soundness.sameVsSame)}`);
console.log(`  Judge alone, A vs regrade: ${compareLine(r.judgeAlone)} · ${ok(r.soundness.judgeAlone)}`);
console.log(`\nHow much luck`);
console.log(`  One reader's good+ share moves by about ${n(r.total.sd)} points between identical runs (range ${n(r.total.low)} to ${n(r.total.high)}).`);
console.log(`  Readers needed for stage 8 to catch a ${MARGIN}-point drop: about ${r.total.needed} (range ${r.total.neededLow} to ${r.total.neededHigh}; round up).`);
console.log(`\nWhere it comes from`);
console.log(`  Judge: about ${pct(r.judge.share)} of the luck (regrade spread ${n(r.judge.sd)} points) · engine: the other ${pct(1 - r.judge.share)}.`);
console.log(`  The judge gave the same grade twice for ${r.grades.same} of ${r.grades.total} picks (${r.grades.total ? pct(r.grades.same / r.grades.total) : "n/a"}).`);
console.log(`  Books that came back in both runs, per reader: ${dist}.`);
console.log(`  If every pick were graded twice and averaged: about ${r.neededGradedTwice} readers instead of ${r.total.needed}.`);
if (r.plain) {
  console.log(`\nThe plain-Claude rule (context only: the bar reads the lead itself, ≥${MARGIN} points; stage 8 is sized from the drop margin)`);
  console.log(`  Run A: ${compareLine(r.plain.leadA)}`);
  console.log(`  Run B: ${compareLine(r.plain.leadB)}`);
  console.log(`  Readers needed for a true ${MARGIN}-point lead's range to clear zero: about ${r.plain.needed} (a reader's lead spreads by about ${n(r.plain.sd)} points; a rough figure, no range).`);
}
console.log(`\nRead with the plan's limits: identical engines agree more than different ones, so stage 8's real spread may be larger; 21 readers give a rough estimate (about ±30%).\n`);
