// Calibration sets: planted picks with the right bucket written first (decision 3.8; close calls
// added by sweep S11, decision 3.21). Pure helpers for evals/calibrate.mts and the scorecard's
// calibration lines; no model calls here.
//
// - judge-calibration: 10 clear misses and clear greats. Pass mark 9 of 10.
// - judge-close-calls: 15 picks at the good/weak line and lesser-known great fits. Pass mark 13.
// With REPEAT=2 each pick is graded twice, afresh: the set passes only if every round reaches the
// mark, and the printout shows how often the judge gave the same grade twice (its own wobble).
import { GOOD_OR_BETTER, type Grade } from "./judge";

export interface CalibrationItem {
  caseId: string;
  title: string;
  author: string;
  expect: "wrong" | "great";
  why: string;
  kind?: string;
}
export interface CalibrationSet {
  set: string;
  description: string;
  passAt?: number;
  items: CalibrationItem[];
}

export const DEFAULT_SET = "judge-calibration";
// The default set keeps its old file name, so the scorecard and past results still find it.
export const resultFile = (set: string) => (set === DEFAULT_SET ? "calibration.json" : `calibration-${set}.json`);
export const passMark = (s: Pick<CalibrationSet, "passAt" | "items">) => s.passAt ?? Math.ceil(s.items.length * 0.9);

// A grade lands in the expected bucket: "great" wants good or excellent; "wrong" wants fail or weak.
export const inBucket = (expect: CalibrationItem["expect"], g: Grade | null) =>
  g !== null && (expect === "great" ? GOOD_OR_BETTER.includes(g) : !GOOD_OR_BETTER.includes(g));

export interface CalibrationSummary {
  total: number;
  passAt: number;
  correctByRound: number[]; // items in the expected bucket, per round
  correct: number; // the lowest round: what the pass mark is held to
  passed: boolean;
  sameGrade: number | null; // with 2+ rounds: items given the same grade every round
  sameBucket: number | null; // with 2+ rounds: items in the same bucket every round
}

// grades[round][item]; null = not scored (a failed call counts as a miss).
export function summarize(set: Pick<CalibrationSet, "passAt" | "items">, grades: Array<Array<Grade | null>>): CalibrationSummary {
  const passAt = passMark(set);
  const correctByRound = grades.map((round) => round.filter((g, i) => inBucket(set.items[i].expect, g)).length);
  const correct = correctByRound.length ? Math.min(...correctByRound) : 0;
  const steady = (f: (g: Grade | null) => unknown) =>
    grades.length < 2 ? null : set.items.filter((_, i) => grades.every((r) => r[i] !== null) && new Set(grades.map((r) => f(r[i]))).size === 1).length;
  return {
    total: set.items.length,
    passAt,
    correctByRound,
    correct,
    passed: correctByRound.length > 0 && correctByRound.every((c) => c >= passAt),
    sameGrade: steady((g) => g),
    sameBucket: steady((g) => g !== null && GOOD_OR_BETTER.includes(g)),
  };
}

export interface CalibrationResult {
  set?: string;
  model: string;
  judgeVersion?: string;
  correct: number;
  total: number;
  passed: boolean;
  correctByRound?: number[];
  sameGrade?: number | null;
}

// The scorecard's line for one calibration set: not run, stale (model or instructions changed),
// or the result.
export function calibrationLine(label: string, cal: CalibrationResult | null, judgeModel: string, judgeVersion: string, howToRun: string): string {
  if (!cal) return `${label}: not run (${howToRun})`;
  if (cal.model !== judgeModel) return `${label}: STALE (calibrated ${cal.model}, judging with ${judgeModel}; ${howToRun})`;
  if (cal.judgeVersion !== judgeVersion) return `${label}: STALE (the judge's instructions changed since it was calibrated; ${howToRun})`;
  const rounds = cal.correctByRound && cal.correctByRound.length > 1 ? ` in every round (${cal.correctByRound.join(", ")})` : "";
  const steady = cal.correctByRound && cal.correctByRound.length > 1 && typeof cal.sameGrade === "number" ? `, same grade twice for ${cal.sameGrade}/${cal.total}` : "";
  return `${label}: ${cal.correct}/${cal.total}${rounds} (${cal.passed ? "passed" : "FAILED: don't trust these scores"}, ${cal.model}${steady})`;
}
