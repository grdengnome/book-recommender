// Comparing two scored runs on the same readers (sweep S2; decisions 3.15 and 3.20).
//
// A difference between two runs is only worth acting on if it's bigger than luck. Two things show
// that, both computed here from grades we already have (no model call, no cost):
// - the per-reader split: for each reader both runs scored, did the second run get more good+
//   picks, fewer, or the same?
// - a 90% range for the difference in good+ picks, from resampling readers: draw as many readers
//   as there are, at random and with replacement (a reader can come up twice, another not at
//   all), recompute the difference, and repeat 10,000 times. The middle 90% of those differences
//   is the range. Whole readers are drawn, not single picks, because a reader's three picks share
//   one brief and rise or fall together. A fixed seed means the same grades always give the same
//   range.
//
// The range is reported, not judged: whether a difference is "good enough" (stage 8's margin, the
// plain-Claude rule) is set from a noise check before stage 8 (decision 3.20).
import { GOOD_OR_BETTER, type Grade } from "./judge";
import type { ScoredCase, ScoredRun } from "./scorecard";

export const DRAWS = 10_000;
export const SEED = 20261206;

export interface ReaderResult {
  id: string;
  label: string;
  goodA: number; // good+ picks in the first run
  goodB: number; // good+ picks in the second run
  picksA: number;
  picksB: number;
}

export type Verdict = "real gain" | "real drop" | "can't tell yet";

export interface Comparison {
  readers: ReaderResult[];
  better: number;
  worse: number;
  same: number;
  pctA: number; // good+ share of picks, 0–100
  pctB: number;
  diff: number; // pctB − pctA, in points
  low: number; // the 90% range for diff
  high: number;
  verdict: Verdict;
}

const isGood = (g: Grade) => GOOD_OR_BETTER.includes(g);
const goodPicks = (c: ScoredCase) => c.score!.picks.filter((p) => isGood(p.relevance)).length;

// Small, fast, seedable random numbers (mulberry32): the same seed always gives the same draws.
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const share = (rs: ReaderResult[], side: "A" | "B") => {
  let good = 0;
  let picks = 0;
  for (const r of rs) {
    good += side === "A" ? r.goodA : r.goodB;
    picks += side === "A" ? r.picksA : r.picksB;
  }
  return picks ? (100 * good) / picks : 0;
};

// The difference's 90% range, from resampling readers. Exported for the tests.
export function rangeOf(readers: ReaderResult[], draws = DRAWS, seed = SEED): { low: number; high: number } {
  if (!readers.length) return { low: 0, high: 0 };
  const random = seeded(seed);
  const diffs = new Float64Array(draws);
  const sample: ReaderResult[] = new Array(readers.length);
  for (let d = 0; d < draws; d++) {
    for (let i = 0; i < readers.length; i++) sample[i] = readers[Math.floor(random() * readers.length)];
    diffs[d] = share(sample, "B") - share(sample, "A");
  }
  diffs.sort();
  const at = (q: number) => diffs[Math.min(draws - 1, Math.max(0, Math.round(q * (draws - 1))))];
  return { low: at(0.05), high: at(0.95) };
}

// Compares run B with run A on the readers both scored. Null when they share none.
export function compareRuns(a: ScoredRun, b: ScoredRun, draws = DRAWS, seed = SEED): Comparison | null {
  const byId = new Map(a.cases.filter((c) => c.score).map((c) => [c.id, c]));
  const readers: ReaderResult[] = b.cases
    .filter((c) => c.score && byId.has(c.id))
    .map((c) => {
      const old = byId.get(c.id)!;
      return { id: c.id, label: c.label || old.label, goodA: goodPicks(old), goodB: goodPicks(c), picksA: old.score!.picks.length, picksB: c.score!.picks.length };
    });
  if (!readers.length) return null;
  const pctA = share(readers, "A");
  const pctB = share(readers, "B");
  const { low, high } = rangeOf(readers, draws, seed);
  const delta = (r: ReaderResult) => r.goodB - r.goodA;
  return {
    readers,
    better: readers.filter((r) => delta(r) > 0).length,
    worse: readers.filter((r) => delta(r) < 0).length,
    same: readers.filter((r) => delta(r) === 0).length,
    pctA,
    pctB,
    diff: pctB - pctA,
    low,
    high,
    verdict: low > 0 ? "real gain" : high < 0 ? "real drop" : "can't tell yet",
  };
}

const sign = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(0)}`;

// One line for the scorecard row.
export function compareLine(c: Comparison): string {
  return `${c.better} better · ${c.worse} worse · ${c.same} same · ${sign(c.diff)} points (90% range ${sign(c.low)} to ${sign(c.high)}) · ${c.verdict}`;
}

// The plain-words summary that opens the terminal printout and the review page, so a result can be
// read without the table. `nameA`/`nameB` are how the two sides are called ("run 1", "plain Claude").
export function plainSummary(c: Comparison, nameA: string, nameB: string): string[] {
  const n = c.readers.length;
  const who = (r: ReaderResult) => `${r.id} (${r.label}): ${r.goodA} → ${r.goodB} good picks`;
  const list = (rs: ReaderResult[], max: number) => rs.slice(0, max).map(who).join("; ") + (rs.length > max ? `; and ${rs.length - max} more` : "");
  const gains = c.readers.filter((r) => r.goodB > r.goodA).sort((x, y) => y.goodB - y.goodA - (x.goodB - x.goodA));
  const drops = c.readers.filter((r) => r.goodB < r.goodA).sort((x, y) => x.goodB - x.goodA - (y.goodB - y.goodA));
  const meaning =
    c.verdict === "real gain"
      ? `Yes, it looks real: even the least favourable draw of readers still shows ${nameB} ahead.`
      : c.verdict === "real drop"
        ? `Yes, it looks real: even the most favourable draw of readers still shows ${nameB} behind.`
        : `Not yet clear: a different group of ${n} readers could show anything from ${sign(c.low)} to ${sign(c.high)} points.`;
  return [
    `${nameA} vs ${nameB} · ${n} readers`,
    `- ${nameB} did better for ${c.better} readers, worse for ${c.worse}, and the same for ${c.same}.`,
    `- Good picks overall: ${nameB} ${Math.round(c.pctB)}% · ${nameA} ${Math.round(c.pctA)}% (${sign(c.diff)} points).`,
    `- Is that a real difference? ${meaning}`,
    `- Biggest gains: ${gains.length ? list(gains, 3) : "none"}.`,
    `- Worth a look: ${drops.length ? list(drops, 5) : "no reader got worse"}.`,
  ];
}

// Every plain-words summary for a scoring: each later run against the first, and each run against
// plain Claude when it was scored too.
export function comparisonSummaries(engineRuns: ScoredRun[], baseline?: ScoredRun): string[][] {
  const out: string[][] = [];
  const first = engineRuns[0];
  for (const run of engineRuns.slice(1)) {
    const c = compareRuns(first, run);
    if (c) out.push(plainSummary(c, first.name, run.name));
  }
  if (baseline) {
    for (const run of engineRuns) {
      const c = compareRuns(baseline, run);
      if (c) out.push(plainSummary(c, "plain Claude", run.name));
    }
  }
  return out;
}
