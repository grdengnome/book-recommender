// Scoring for the real-reader check (D3b plan, docs/quality/d3b-real-reader-plan.md; decision 3.19).
// Pure functions: no files, no model calls.
//
// Each reader has 3 loved/disliked pairs. A pair scores 1 when the judge graded the loved book
// higher, ½ for a tie, 0 otherwise; guessing averages 50%. The 95% range resamples whole readers
// (their pairs share one profile), as in decision 3.20.
import { seeded } from "../judge/compare";
import type { Grade } from "../judge/judge";

export const GRADE_ORDER: Grade[] = ["fail", "weak", "good", "excellent"];
const rank = (g: Grade | null) => (g === null ? -1 : GRADE_ORDER.indexOf(g));

// The plan's pass marks, set before the data was opened.
export const PASS = { rightReader: 0.6, rangeLowAbove: 0.5, scrambleLow: 0.4, scrambleHigh: 0.6 };
const DRAWS = 10_000;
const SCRAMBLES = 1_000;
const MIN_READERS = 10;

// One reader's graded hidden books: loved[i] is paired with disliked[i].
export interface ReaderGrades {
  loved: Array<Grade | null>;
  disliked: Array<Grade | null>;
}

// null when either grade is missing (a failed judge call): the pair isn't scored.
export function pairPoint(loved: Grade | null, disliked: Grade | null): number | null {
  if (loved === null || disliked === null) return null;
  const a = rank(loved), b = rank(disliked);
  return a > b ? 1 : a === b ? 0.5 : 0;
}

export function readerPoints(r: ReaderGrades): number[] {
  const out: number[] = [];
  for (let i = 0; i < Math.min(r.loved.length, r.disliked.length); i++) {
    const p = pairPoint(r.loved[i], r.disliked[i]);
    if (p !== null) out.push(p);
  }
  return out;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

export interface Accuracy {
  readers: number;
  pairs: number;
  ties: number;
  score: number; // share of points, 0–1
  low: number | null; // 95% range (null below MIN_READERS readers)
  high: number | null;
}

export function accuracy(readers: ReaderGrades[], seed = 20261208): Accuracy {
  return accuracyFromPoints(readers.map(readerPoints).filter((p) => p.length), seed);
}

// The scramble test: within each reader, which 3 of the 6 books count as "loved" is shuffled at
// random, many times. Its average is 50% by design for any grades, so it proves the scorer is
// symmetric (ties ½, pairs not lopsided), not that the judge is better than chance: for that, see
// permutationP below.
export function scramble(readers: ReaderGrades[], seed = 20261208): number {
  const rand = seeded(seed);
  const scores: number[] = [];
  for (let s = 0; s < SCRAMBLES; s++) {
    const pts: number[] = [];
    for (const r of readers) {
      const books = [...r.loved, ...r.disliked];
      for (let i = books.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [books[i], books[j]] = [books[j], books[i]];
      }
      const half = Math.floor(books.length / 2);
      pts.push(...readerPoints({ loved: books.slice(0, half), disliked: books.slice(half) }));
    }
    scores.push(mean(pts));
  }
  return mean(scores);
}

// The pass marks, applied. wrong is null when the wrong-reader test wasn't run.
export interface Verdicts {
  rightReader: boolean | null; // null below MIN_READERS readers (too few to tell)
  scramble: boolean;
  personalization: boolean | null;
}

export function verdicts(right: Accuracy, scrambled: number, wrong: { right: Accuracy; wrong: Accuracy } | null): Verdicts {
  return {
    rightReader: right.low === null ? null : right.score >= PASS.rightReader && right.low > PASS.rangeLowAbove,
    scramble: scrambled >= PASS.scrambleLow && scrambled <= PASS.scrambleHigh,
    personalization: wrong ? wrong.right.score > wrong.wrong.score : null,
  };
}

// Reported, not pass/fail: pairs whose two books are both below (lesser-known) or both at or above
// (well-known) the median Goodreads rating count of all hidden books.
export function knownSplit(pairs: Array<{ point: number; lovedCount: number; dislikedCount: number }>) {
  const counts = pairs.flatMap((p) => [p.lovedCount, p.dislikedCount]).sort((a, b) => a - b);
  const median = counts.length ? counts[Math.floor(counts.length / 2)] : 0;
  const group = (f: (p: (typeof pairs)[number]) => boolean) => {
    const g = pairs.filter(f);
    return { pairs: g.length, score: mean(g.map((p) => p.point)) };
  };
  return {
    median,
    lesserKnown: group((p) => p.lovedCount < median && p.dislikedCount < median),
    wellKnown: group((p) => p.lovedCount >= median && p.dislikedCount >= median),
    mixed: group((p) => (p.lovedCount < median) !== (p.dislikedCount < median)),
  };
}

// The wrong-reader assignment: reader i gets reader (i+1)'s profile, round the group, so nobody
// keeps their own.
export const donorFor = (i: number, n: number) => (i + 1) % n;

// --- Added Dec 8, before any grading (PR review; plan section "Additions before the run") --------
// All reported, none a pass mark.

// A popularity baseline: the same pairs, "loved" predicted by a number alone (higher = loved), with
// ties ½. If the judge doesn't clearly beat this, its score may be popularity, not taste.
export function baselineAccuracy(pairsByReader: Array<Array<{ loved: number | null; disliked: number | null }>>, seed = 20261208): Accuracy {
  const asGrades = pairsByReader.map((pairs) => pairs.filter((p) => p.loved !== null && p.disliked !== null));
  const per = asGrades.map((pairs) => pairs.map((p) => (p.loved! > p.disliked! ? 1 : p.loved === p.disliked ? 0.5 : 0))).filter((p) => p.length);
  return accuracyFromPoints(per, seed);
}

export function accuracyFromPoints(per: number[][], seed = 20261208): Accuracy {
  const all = per.flat();
  let low: number | null = null, high: number | null = null;
  if (per.length >= MIN_READERS) {
    const rand = seeded(seed);
    const draws: number[] = [];
    for (let d = 0; d < DRAWS; d++) {
      const sample: number[] = [];
      for (let i = 0; i < per.length; i++) sample.push(...per[Math.floor(rand() * per.length)]);
      draws.push(mean(sample));
    }
    draws.sort((a, b) => a - b);
    [low, high] = [quantile(draws, 0.025), quantile(draws, 0.975)];
  }
  return { readers: per.length, pairs: all.length, ties: all.filter((p) => p === 0.5).length, score: mean(all), low, high };
}

// "Within about 5 points" of a baseline reads "not shown to beat popularity" (plan addition).
export const BASELINE_MARGIN = 0.05;

// The real "better than chance" check: the share of label-shuffled scores at least as high as the
// real one (a permutation p-value). Under 0.05 means chance alone rarely scores this well.
// The scramble mark itself only proves the scorer is symmetric (its average is 50% by design).
export function permutationP(readers: ReaderGrades[], real: number, seed = 20261208): number {
  const rand = seeded(seed);
  let atLeast = 0;
  for (let s = 0; s < SCRAMBLES; s++) {
    const pts: number[] = [];
    for (const r of readers) {
      const books = [...r.loved, ...r.disliked];
      for (let i = books.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [books[i], books[j]] = [books[j], books[i]];
      }
      const half = Math.floor(books.length / 2);
      pts.push(...readerPoints({ loved: books.slice(0, half), disliked: books.slice(half) }));
    }
    if (mean(pts) >= real - 1e-12) atLeast++;
  }
  return (atLeast + 1) / (SCRAMBLES + 1);
}

// Personalization, read properly: per reader, right-profile score minus wrong-profile score on
// the pairs scored in both, with a 95% range from resampling readers. "Barely beats" (the plan's
// wording) means this range includes 0: "personalization not shown".
export function pairedDifference(right: ReaderGrades[], wrong: ReaderGrades[], seed = 20261208): { readers: number; diff: number; low: number | null; high: number | null } {
  // Pair by pair, a point counts only when both the right and the wrong profile scored it.
  const both = right.map((r, i) => {
    const w = wrong[i];
    const a: number[] = [], b: number[] = [];
    if (w) for (let k = 0; k < Math.min(r.loved.length, r.disliked.length); k++) {
      const pr = pairPoint(r.loved[k], r.disliked[k]);
      const pw = pairPoint(w.loved[k], w.disliked[k]);
      if (pr !== null && pw !== null) { a.push(pr); b.push(pw); }
    }
    return { a, b };
  });
  return pairedDifferenceFromPoints(both.map((x) => x.a), both.map((x) => x.b), seed);
}

// The same, from per-reader point lists (used by the bake-off, where version C scores pairs
// directly). right[i][k] and wrong[i][k] are reader i's pair k under each profile; null = unscored.
export function pairedDifferenceFromPoints(right: Array<Array<number | null>>, wrong: Array<Array<number | null>>, seed = 20261208): { readers: number; diff: number; low: number | null; high: number | null } {
  const diffs: number[] = [];
  right.forEach((r, i) => {
    const w = wrong[i];
    if (!w) return;
    const a: number[] = [], b: number[] = [];
    r.forEach((p, k) => { if (p !== null && w[k] !== null && w[k] !== undefined) { a.push(p); b.push(w[k]!); } });
    if (a.length) diffs.push(mean(a) - mean(b));
  });
  let low: number | null = null, high: number | null = null;
  if (diffs.length >= MIN_READERS) {
    const rand = seeded(seed);
    const draws: number[] = [];
    for (let d = 0; d < DRAWS; d++) {
      let s = 0;
      for (let i = 0; i < diffs.length; i++) s += diffs[Math.floor(rand() * diffs.length)];
      draws.push(s / diffs.length);
    }
    draws.sort((x, y) => x - y);
    [low, high] = [quantile(draws, 0.025), quantile(draws, 0.975)];
  }
  return { readers: diffs.length, diff: mean(diffs), low, high };
}

// --- The judge bake-off's pass marks (docs/quality/judge-bakeoff-plan.md, frozen Dec 12) ---------
export const BAKEOFF = {
  screenGap: 0.05, // right reader beats wrong reader by at least 5 points
  maxTies: 0.15, // ties (or, for pairwise, contradictions) under 15% of pairs
  screenAccuracyDrop: 0.05, // no more than 5 points below today's judge on the same pairs
  confirmAccuracy: 0.6, // at least 60%, with the range above 50%
};

export interface ArmResult {
  accuracy: Accuracy;
  ties: number; // share of pairs scored ½
  paired: { readers: number; diff: number; low: number | null; high: number | null } | null;
}

// Stage 1: does this version advance? (null when there's no wrong-reader check to read.)
// For pairwise (C), contradictions aren't held to the tie bar (amendment 3).
export function screenVerdict(arm: ArmResult, control: Accuracy, pairwise = false): { advances: boolean | null; reasons: string[] } {
  if (!arm.paired) return { advances: null, reasons: ["no wrong-reader check"] };
  const checks = [
    { ok: arm.paired.diff >= BAKEOFF.screenGap, why: "right reader beats wrong by 5+ points" },
    ...(pairwise ? [] : [{ ok: arm.ties < BAKEOFF.maxTies, why: "ties under 15%" }]),
    { ok: arm.accuracy.score >= control.score - BAKEOFF.screenAccuracyDrop - 1e-9, why: "accuracy within 5 points of today's judge" },
  ];
  return { advances: checks.every((c) => c.ok), reasons: checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.why}`) };
}

// Stage 2: is the winner confirmed? Compared with today's judge (A) on the same pairs (amendment 2).
export function confirmVerdict(arm: ArmResult, control: ArmResult, pairwise = false): { confirmed: boolean | null; reasons: string[]; controlAlsoPersonalizes: boolean } {
  const controlAlsoPersonalizes = !!(control.paired && control.paired.low !== null && control.paired.low > 0);
  if (!arm.paired || arm.paired.low === null || arm.accuracy.low === null) return { confirmed: null, reasons: ["too few readers to tell"], controlAlsoPersonalizes };
  const checks = [
    { ok: arm.paired.low > 0, why: "right beats wrong, range above zero" },
    { ok: arm.accuracy.score >= BAKEOFF.confirmAccuracy && arm.accuracy.low > PASS.rangeLowAbove, why: "accuracy 60%+, range above 50%" },
    ...(pairwise ? [] : [{ ok: arm.ties < BAKEOFF.maxTies, why: "ties under 15%" }]),
    { ok: arm.accuracy.score >= control.accuracy.score - BAKEOFF.screenAccuracyDrop - 1e-9, why: "accuracy within 5 points of today's judge" },
  ];
  return { confirmed: checks.every((c) => c.ok), reasons: checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.why}`), controlAlsoPersonalizes };
}
