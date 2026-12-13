// The noise check (D3c; plan in docs/quality/d3c-noise-plan.md; decisions 3.20, 3.25).
//
// Today's engine runs twice with nothing changed (A and B), and run A is graded a second time
// with the judge's memory off (the "regrade"). Every difference is then luck, and these functions
// turn the grades into what stage 8 needs:
// - the spread: how far one reader's share of good+ picks moves between two runs (a standard
//   deviation, in points), with a 95% range from resampling readers;
// - readers needed to catch the margin: (Z × spread ÷ margin)², with Z = 1.96 + 0.84 (95%
//   confidence, an 80% chance of catching a real drop of that size);
// - the split: the regrade's spread is the judge's luck alone; A vs B holds the engine's and the
//   judge's, so the judge's share is their ratio of squares, and the engine's is the rest;
// - readers needed if every pick is graded twice and averaged, which halves the judge's part.
// Free: it only reads scored files. Nothing here is a pass mark except the two "range includes
// zero" checks, which come from compare.ts.
import { GOOD_OR_BETTER } from "./judge";
import { compareRuns, cut, seeded, DRAWS, SEED, HIGH_Q, LOW_Q, type Comparison } from "./compare";
import type { ScoredCase, ScoredRun } from "./scorecard";

export const MARGIN = 10; // points, decision 3.25
export const Z = 1.959964 + 0.841621; // 95% two-sided confidence + 80% power

// One reader's difference (second minus first), in points of good+ share.
export function readerDiffs(c: Comparison): number[] {
  return c.readers.map((r) => 100 * ((r.picksB ? r.goodB / r.picksB : 0) - (r.picksA ? r.goodA / r.picksA : 0)));
}

// Sample standard deviation (n − 1). 0 for fewer than 2 values.
export function spread(xs: number[]): number {
  if (xs.length < 2) return 0;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (xs.length - 1));
}

// Readers needed for a difference of `margin` points to have its 95% range clear zero, 80% of the
// time. Rounded up.
export function readersNeeded(sd: number, margin = MARGIN): number {
  return Math.ceil(((Z * sd) / margin) ** 2);
}

// The spread's 95% range, from resampling readers (fixed seed, so the same grades give the same range).
export function spreadRange(diffs: number[], draws = DRAWS, seed = SEED): { low: number; high: number } {
  if (diffs.length < 2) return { low: 0, high: 0 };
  const random = seeded(seed);
  const out = new Float64Array(draws);
  const sample = new Array<number>(diffs.length);
  for (let d = 0; d < draws; d++) {
    for (let i = 0; i < diffs.length; i++) sample[i] = diffs[Math.floor(random() * diffs.length)];
    out[d] = spread(sample);
  }
  out.sort();
  return { low: cut(out, LOW_Q), high: cut(out, HIGH_Q) };
}

const goodShare = (c: ScoredCase) => {
  const picks = c.score?.picks ?? [];
  return picks.length ? (100 * picks.filter((p) => GOOD_OR_BETTER.includes(p.relevance)).length) / picks.length : 0;
};

// Each reader's lead over plain Claude in one run, in points, for readers both scored.
export function leads(run: ScoredRun, baseline: ScoredRun): Map<string, number> {
  const base = new Map(baseline.cases.filter((c) => c.score).map((c) => [c.id, goodShare(c)]));
  const out = new Map<string, number>();
  for (const c of run.cases) if (c.score && base.has(c.id)) out.set(c.id, goodShare(c) - base.get(c.id)!);
  return out;
}

// How often the judge gave the same relevance grade to the same pick twice (run A vs its regrade).
export function sameGradeShare(a: ScoredRun, regrade: ScoredRun): { same: number; total: number } {
  const byId = new Map(regrade.cases.filter((c) => c.score).map((c) => [c.id, c]));
  let same = 0;
  let total = 0;
  for (const c of a.cases) {
    const r = byId.get(c.id);
    if (!c.score || !r?.score) continue;
    const n = Math.min(c.score.picks.length, r.score.picks.length);
    for (let i = 0; i < n; i++) {
      // Same pick only: the regrade grades the same books in the same order.
      if (c.picks[i]?.title !== r.picks[i]?.title) continue;
      total++;
      if (c.score.picks[i].relevance === r.score.picks[i].relevance) same++;
    }
  }
  return { same, total };
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// How many of each reader's books came back in both runs (0–3), for readers both ran.
export function overlap(a: ScoredRun, b: ScoredRun): number[] {
  const byId = new Map(b.cases.map((c) => [c.id, c]));
  return a.cases
    .filter((c) => byId.has(c.id) && c.picks.length && byId.get(c.id)!.picks.length)
    .map((c) => {
      const other = new Set(byId.get(c.id)!.picks.map((p) => norm(p.title)));
      return c.picks.filter((p) => other.has(norm(p.title))).length;
    });
}

export interface NoiseReport {
  sameVsSame: Comparison; // A vs B
  judgeAlone: Comparison; // A vs the regrade
  total: { sd: number; low: number; high: number; needed: number; neededLow: number; neededHigh: number };
  judge: { sd: number; share: number }; // share of the total variance, 0–1 (capped at 1)
  neededGradedTwice: number;
  grades: { same: number; total: number };
  overlap: number[];
  plain?: {
    leadA: Comparison; // plain Claude vs A
    leadB: Comparison; // plain Claude vs B
    sd: number; // spread of a reader's lead over plain Claude (both runs pooled)
    needed: number;
  };
  soundness: { sameVsSame: boolean; judgeAlone: boolean }; // pass marks: each range includes zero
}

const includesZero = (c: Comparison) => c.low <= 0 && c.high >= 0;

export function noiseReport(a: ScoredRun, b: ScoredRun, regrade: ScoredRun, baseline?: ScoredRun): NoiseReport | null {
  const sameVsSame = compareRuns(a, b);
  const judgeAlone = compareRuns(a, regrade);
  if (!sameVsSame || !judgeAlone) return null;
  const diffs = readerDiffs(sameVsSame);
  const sd = spread(diffs);
  const range = spreadRange(diffs);
  const judgeSd = spread(readerDiffs(judgeAlone));
  const judgeShare = sd > 0 ? Math.min(1, judgeSd ** 2 / sd ** 2) : 0;
  // Grading twice and averaging halves the judge's variance in each run's score.
  const twiceSd = Math.sqrt(Math.max(0, sd ** 2 - judgeSd ** 2 / 2));
  let plain: NoiseReport["plain"];
  if (baseline) {
    const leadA = compareRuns(baseline, a);
    const leadB = compareRuns(baseline, b);
    if (leadA && leadB) {
      // The same baseline grades sit under both runs; each run's per-reader lead is one sample of
      // "engine minus plain Claude", so both runs together estimate its spread.
      const pooled = [...leads(a, baseline).values(), ...leads(b, baseline).values()];
      const psd = spread(pooled);
      plain = { leadA, leadB, sd: psd, needed: readersNeeded(psd) };
    }
  }
  return {
    sameVsSame,
    judgeAlone,
    total: { sd, low: range.low, high: range.high, needed: readersNeeded(sd), neededLow: readersNeeded(range.low), neededHigh: readersNeeded(range.high) },
    judge: { sd: judgeSd, share: judgeShare },
    neededGradedTwice: readersNeeded(twiceSd),
    grades: sameGradeShare(a, regrade),
    overlap: overlap(a, b),
    plain,
    soundness: { sameVsSame: includesZero(sameVsSame), judgeAlone: includesZero(judgeAlone) },
  };
}
