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
  const per = readers.map(readerPoints).filter((p) => p.length);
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

// The scramble test: within each reader, which 3 of the 6 books count as "loved" is shuffled at
// random, many times. A sound scorer lands near 50%; one that leaks the real labels doesn't.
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
