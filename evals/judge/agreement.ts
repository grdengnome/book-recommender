// How far the second judge agrees with the main judge (sweep S11; PR D3a).
//
// Two independent graders that often disagree on a pick mean neither grade can be trusted there.
// Three things make the cross-check worth reading:
// - a random sample of readers, drawn from a fixed seed, instead of always the first few. The same
//   seed always picks the same readers, so a rescoring reuses remembered answers and costs nothing.
// - agreement adjusted for chance (Cohen's kappa). If 85% of picks are good+, two graders that
//   guessed would still agree about 75% of the time; kappa counts only the agreement beyond that:
//   1 is perfect, 0 is no better than chance. The pass mark, 0.6, sits at the line where "moderate"
//   becomes "substantial" agreement (Landis and Koch put it at 0.61).
// - agreement on the weak picks alone. Kappa drops when nearly every pick is good+ (the "kappa
//   paradox"), so this shows directly whether the second judge also catches the weak ones.
// A 95% range comes from resampling whole readers (their three picks share one brief), like the
// comparison range in compare.ts. With about 40 picks the range is wide (one or two disagreements
// can move kappa across 0.6), so a pass whose range dips below the mark reads "consistent with"
// substantial agreement, not proof of it, and the weak-picks count is the more direct signal. The
// range covers which readers were sampled, not the judges' own randomness (remembered answers are
// reused). Pure arithmetic: no model calls, no cost.
import { seeded } from "./compare";

// The sample size for a decision run: about 40 picks, 14 readers of 3. The second judge is off by
// default (about $0.05 a reader) and on at decision points: stage 8, Gate 3, a judge change, and a
// spot check at each checkpoint (Grim, Dec 7; decision 3.21).
export const SECOND_JUDGE_READERS = 14;
export const SECOND_JUDGE_DEFAULT = 0;
export const SECOND_JUDGE_SEED = 20261207;
// The pass mark, set before running (decision 3.21).
export const KAPPA_BAR = 0.6;
const DRAWS = 10_000;
// Fewer readers than this gives no range (as compare.ts: too few to vary).
const MIN_READERS = 10;

// One pick graded by both judges: is it good+ for each?
export type Pair = [main: boolean, second: boolean];

// The same ids and seed always give the same readers, whatever order the ids came in.
export function sampleReaders(ids: string[], n: number, seed = SECOND_JUDGE_SEED): Set<string> {
  const pool = [...new Set(ids)].sort();
  const rand = seeded(seed);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return new Set(pool.slice(0, Math.max(0, n)));
}

// Cohen's kappa for two yes/no graders. null when chance agreement is already total (every pick in
// one bucket for both), where kappa can't be computed.
export function cohensKappa(pairs: Pair[]): number | null {
  const n = pairs.length;
  if (!n) return null;
  let agree = 0, mainYes = 0, secondYes = 0;
  for (const [a, b] of pairs) {
    if (a === b) agree++;
    if (a) mainYes++;
    if (b) secondYes++;
  }
  const observed = agree / n;
  const chance = (mainYes / n) * (secondYes / n) + (1 - mainYes / n) * (1 - secondYes / n);
  if (chance >= 1) return null;
  return (observed - chance) / (1 - chance);
}

export interface Agreement {
  readers: number;
  compared: number; // picks both judges graded
  agreed: number;
  kappa: number | null;
  low: number | null; // 95% range for kappa (null below MIN_READERS readers)
  high: number | null;
  weakByMain: number; // picks the main judge called weak or fail
  weakAgreed: number; // of those, the second judge agreed
  passed: boolean | null; // kappa ≥ KAPPA_BAR; null when not measurable
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

// byReader: each reader's pairs. A draw whose kappa can't be computed is left out of the range.
export function agreementOf(byReader: Pair[][], seed = SECOND_JUDGE_SEED): Agreement {
  const readers = byReader.filter((r) => r.length);
  const all = readers.flat();
  const kappa = cohensKappa(all);
  let low: number | null = null, high: number | null = null;
  if (kappa !== null && readers.length >= MIN_READERS) {
    const rand = seeded(seed);
    const draws: number[] = [];
    for (let d = 0; d < DRAWS; d++) {
      const sample: Pair[] = [];
      for (let i = 0; i < readers.length; i++) sample.push(...readers[Math.floor(rand() * readers.length)]);
      const k = cohensKappa(sample);
      if (k !== null) draws.push(k);
    }
    draws.sort((a, b) => a - b);
    if (draws.length) [low, high] = [quantile(draws, 0.025), quantile(draws, 0.975)];
  }
  const weak = all.filter(([a]) => !a);
  return {
    readers: readers.length,
    compared: all.length,
    agreed: all.filter(([a, b]) => a === b).length,
    kappa,
    low,
    high,
    weakByMain: weak.length,
    weakAgreed: weak.filter(([, b]) => !b).length,
    passed: kappa === null ? null : kappa >= KAPPA_BAR,
  };
}

// One line for the printout and the review page.
export function agreementLine(a: Agreement, model: string): string {
  if (!a.compared) return `Second judge: not run (for decision runs, set SECOND_JUDGE=${SECOND_JUDGE_READERS})`;
  const k = a.kappa === null
    ? "beyond chance: can't compute (every pick in one bucket)"
    : `beyond chance (Cohen's kappa) ${a.kappa.toFixed(2)}${a.low !== null ? `, 95% range ${a.low.toFixed(2)} to ${a.high!.toFixed(2)}` : " (too few readers for a range)"}`;
  const weak = a.weakByMain ? `agreed on ${a.weakAgreed}/${a.weakByMain} picks the main judge called weak` : "no weak picks to compare";
  const shaky = a.passed && a.low !== null && a.low < KAPPA_BAR ? `; the range dips below it, so consistent with substantial agreement, not proof of it` : "";
  const mark = a.passed === null ? "pass mark not measurable" : a.passed ? `PASS (mark ${KAPPA_BAR}${shaky})` : `MISS (mark ${KAPPA_BAR})`;
  return `Second judge (${model}, ${a.readers} readers): agreed on ${a.agreed}/${a.compared} picks (good+ or not) · ${k} · ${weak} · ${mark}`;
}
