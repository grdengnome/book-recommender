// Comparing two scored runs on the same readers (sweep S2; decisions 3.15 and 3.20).
//
// A difference between two runs is only worth acting on if it's bigger than luck. Two things show
// that, both computed here from grades we already have (no model call, no cost):
// - the per-reader split: for each reader both runs scored, did the second run get more good+
//   picks, fewer, or the same?
// - a 95% range for the difference in good+ picks (shown when at least MIN_READERS readers were
//   scored in both), from resampling readers: draw as many readers
//   as there are, at random and with replacement (a reader can come up twice, another not at
//   all), recompute the difference, and repeat 10,000 times. The middle 95% of those differences
//   is the range (95%, Anthropic's usual level for eval error bars; Grim, Dec 6). Whole readers are drawn, not single picks, because a reader's three picks share
//   one brief and rise or fall together. A fixed seed means the same grades always give the same
//   range.
//
// - a luck check on the readers who changed (decision 3.27): if nothing really changed, each
//   changed reader was as likely to move up as down, so how often would luck alone give a split
//   this lopsided (sizes included)? When the range says "real" but this check says luck could do
//   it 1 time in 20 or more, the verdict stays and is marked fragile: read it as not yet clear, and regrade once only if a
//   decision depends on it (Grim, Dec 14: no reruns by reflex).
//   The resampled range can come out too narrow when only a handful of readers change (it never
//   draws a move it didn't see: D3c, Dec 13). The flag doesn't change the verdict, because in
//   simulation that caught 34% of planted drops on 21-reader tests instead of 47%.
//   The check sums each reader's change in share, unweighted, while the range uses the pooled
//   share of picks; they agree when every reader has the same number of picks, and can differ a
//   little when a run returned fewer picks for someone (rare).
//
// The range is reported, not judged: whether a difference is "good enough" (stage 8's margin, the
// plain-Claude rule) is Grim's call before stage 8; a noise check sets how many readers that needs
// (decision 3.20).
import { GOOD_OR_BETTER, type Grade } from "./judge";
import type { ScoredCase, ScoredRun } from "./scorecard";

export const DRAWS = 10_000;
export const SEED = 20261206;
// The range's cut points: the middle 95% of the 10,000 differences.
export const LOW_Q = 0.025;
export const HIGH_Q = 0.975;
// With very few readers the redraws have almost nothing to vary, so the range comes out far too
// narrow (3 readers held zero far less often than the stated level in simulation). Below this many
// shared readers, no range or verdict is given (PR #68 review).
export const MIN_READERS = 10;

// At or above this (luck gives the split 1 time in 20 or more), a "real" verdict is marked fragile.
export const LUCK_LEVEL = 0.05;
// Up to this many changed readers, every up/down pattern is counted exactly (2^20 ≈ 1M); above it,
// a fixed-seed sample of DRAWS patterns is used.
export const EXACT_UP_TO = 20;

export interface ReaderResult {
  id: string;
  label: string;
  goodA: number; // good+ picks in the first run
  goodB: number; // good+ picks in the second run
  picksA: number;
  picksB: number;
}

export type Verdict = "real gain" | "real drop" | "can't tell yet" | "too few readers to tell";

export interface Comparison {
  readers: ReaderResult[];
  better: number;
  worse: number;
  same: number;
  pctA: number; // good+ share of picks, 0–100
  pctB: number;
  diff: number; // pctB − pctA, in points
  low: number; // the 95% range for diff
  high: number;
  verdict: Verdict;
  changed: number; // readers whose share of good picks moved
  luck: number; // how often luck alone gives a split this lopsided, 0–1 (1 when nobody changed)
  fragile: boolean; // the verdict says "real" but luck could do it more than 1 time in 20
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

// The difference's 95% range, from resampling readers. Exported for the tests.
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
  return { low: cut(diffs, LOW_Q), high: cut(diffs, HIGH_Q) };
}

// How often luck alone gives a split at least this lopsided: each reader who changed is given a
// fair coin for whether their move went up or down (keeping its size), and we count how often the
// total lands at least as far from zero as the real one. Readers who didn't change add nothing.
// Exported for the tests.
export function luckOf(diffs: number[], draws = DRAWS, seed = SEED): number {
  const sizes = diffs.filter((d) => Math.abs(d) > 1e-9).map(Math.abs);
  const m = sizes.length;
  if (!m) return 1;
  const observed = Math.abs(diffs.reduce((a, d) => a + d, 0)) - 1e-9;
  const total = sizes.reduce((a, d) => a + d, 0);
  let hits = 0;
  if (m <= EXACT_UP_TO) {
    for (let mask = 0; mask < 1 << m; mask++) {
      let up = 0;
      for (let i = 0; i < m; i++) if (mask & (1 << i)) up += sizes[i];
      if (Math.abs(2 * up - total) >= observed) hits++;
    }
    return hits / (1 << m);
  }
  const random = seeded(seed);
  for (let d = 0; d < draws; d++) {
    let sum = 0;
    for (let i = 0; i < m; i++) sum += random() < 0.5 ? sizes[i] : -sizes[i];
    if (Math.abs(sum) >= observed) hits++;
  }
  return (hits + 1) / (draws + 1); // never 0 from a sample
}

// The value at share q of a sorted list (q = 0.025: 2.5% of the values are below it).
export function cut(sorted: ArrayLike<number>, q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];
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
  // Better or worse by each reader's share of good picks, so a reader scored on fewer than 3 picks
  // in one run is compared fairly (PR #68 review).
  const delta = (r: ReaderResult) => {
    const d = (r.picksB ? r.goodB / r.picksB : 0) - (r.picksA ? r.goodA / r.picksA : 0);
    return Math.abs(d) < 1e-9 ? 0 : d;
  };
  const verdict: Verdict = readers.length < MIN_READERS ? "too few readers to tell" : low > 0 ? "real gain" : high < 0 ? "real drop" : "can't tell yet";
  const diffs = readers.map(delta);
  const luck = luckOf(diffs, draws, seed);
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
    verdict,
    changed: diffs.filter((d) => d !== 0).length,
    luck,
    fragile: (verdict === "real gain" || verdict === "real drop") && luck >= LUCK_LEVEL,
  };
}

const sign = (n: number) => {
  const r = Math.round(n);
  return `${r > 0 ? "+" : ""}${r === 0 ? 0 : r}`; // never "-0"
};

const rangeText = (c: Comparison) =>
  c.verdict === "too few readers to tell" ? `${c.readers.length} readers, under ${MIN_READERS}: no range` : `95% range ${sign(c.low)} to ${sign(c.high)}`;

// "about 1 time in 8"
const oneIn = (p: number) => `about 1 time in ${Math.max(1, Math.round(1 / p))}`;
const fragileText = (c: Comparison) =>
  c.fragile ? ` (fragile: only ${c.changed} readers changed, and luck gives a split like this ${oneIn(c.luck)}; not yet clear: regrade only if a decision depends on it)` : "";

// One line for the "Compared with" row.
export function compareLine(c: Comparison): string {
  return `${c.better} better · ${c.worse} worse · ${c.same} same · ${sign(c.diff)} points (${rangeText(c)}) · ${c.verdict}${fragileText(c)}`;
}

// The split and range alone, for the plain-Claude row, which prints its own exact difference.
export function splitAndRange(c: Comparison): string {
  return `${c.better} better, ${c.worse} worse, ${c.same} same · ${rangeText(c)}${c.fragile ? " · fragile" : ""}`;
}

// The plain-words summary that opens the terminal printout and the review page, so a result can be
// read without the table. `nameA`/`nameB` are how the two sides are called ("run 1", "plain Claude").
// Held-out runs pass perReader: false: the counts and totals stay, the named readers go (3.28).
export function plainSummary(c: Comparison, nameA: string, nameB: string, { perReader = true }: { perReader?: boolean } = {}): string[] {
  const n = c.readers.length;
  const who = (r: ReaderResult) => `${r.id} (${r.label}): ${r.goodA} → ${r.goodB} good picks`;
  const list = (rs: ReaderResult[], max: number) => rs.slice(0, max).map(who).join("; ") + (rs.length > max ? `; and ${rs.length - max} more` : "");
  const gains = c.readers.filter((r) => r.goodB > r.goodA).sort((x, y) => y.goodB - y.goodA - (x.goodB - x.goodA));
  const drops = c.readers.filter((r) => r.goodB < r.goodA).sort((x, y) => x.goodB - x.goodA - (y.goodB - y.goodA));
  // Careful wording: when nothing changed, about 1 comparison in 20 still shows a "probably real"
  // gap by chance, so the label says how often, rather than claiming certainty (PR #68 review).
  const meaning = c.fragile
    ? `Fragile: the 95% range clears zero, but only ${c.changed} of ${n} readers changed (${c.better} better, ${c.worse} worse), and luck alone gives a split like that ${oneIn(c.luck)}. Count it as not yet clear; regrade once only if a decision depends on it.`
    : c.verdict === "too few readers to tell"
      ? `Too few readers to tell: only ${n} were scored in both, and at least ${MIN_READERS} are needed for a fair read.`
      : c.verdict === "real gain"
        ? `Probably real: a gap this size in ${nameB}'s favour would show up by chance less than 1 time in 20 when nothing changed.`
        : c.verdict === "real drop"
          ? `Probably real: a drop this size for ${nameB} would show up by chance less than 1 time in 20 when nothing changed.`
          : `Not yet clear: a different group of ${n} readers would most likely land somewhere between ${sign(c.low)} and ${sign(c.high)} points.`;
  return [
    `${nameA} vs ${nameB} · ${n} readers`,
    `- ${nameB} did better for ${c.better} readers, worse for ${c.worse}, and the same for ${c.same}.`,
    `- Good picks overall: ${nameB} ${Math.round(c.pctB)}% · ${nameA} ${Math.round(c.pctA)}% (${sign(c.diff)} points).`,
    `- Is that a real difference? ${meaning}`,
    ...(perReader
      ? [`- Biggest gains: ${gains.length ? list(gains, 3) : "none"}.`, `- Worth a look: ${drops.length ? list(drops, 5) : "no reader got worse"}.`]
      : []),
  ];
}

// Every plain-words summary for a scoring: each later run against the first, and each run against
// plain Claude when it was scored too.
export function comparisonSummaries(engineRuns: ScoredRun[], baseline?: ScoredRun, opts: { perReader?: boolean } = {}): string[][] {
  const out: string[][] = [];
  const first = engineRuns[0];
  for (const run of engineRuns.slice(1)) {
    const c = compareRuns(first, run);
    if (c) out.push(plainSummary(c, first.name, run.name, opts));
  }
  if (baseline) {
    for (const run of engineRuns) {
      const c = compareRuns(baseline, run);
      if (c) out.push(plainSummary(c, "plain Claude", run.name, opts));
    }
  }
  return out;
}
