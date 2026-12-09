// The real-reader check, paid part (D3b plan, steps 4–5; decision 3.19). For each test reader the
// judge reads their profile brief and grades their 6 hidden books (in two sets of 3, loved and
// disliked mixed, never told which is which). Then: pair accuracy with a 95% range, the scramble
// test, the wrong-reader test, and the lesser-known vs well-known split, against the plan's pass
// marks. Judge answers are remembered, so a rerun or the full run after the smoke test only pays
// for new questions.
//
//   Smoke test (3 readers, no wrong-reader test, about $0.21; it measures the real cost per reader):
//   READERS=3 WRONG=0 MAX_USD=1 READERS_DATA=/workspaces/goodreads node --env-file=.env.local --import ./tests/support/resolve.mts evals/real-readers/run.mts
//   Full run (30 readers, 15 of them also with a wrong profile; about $2.95 at $0.07 a reader):
//   READERS=30 WRONG=15 MAX_USD=3.5 READERS_DATA=/workspaces/goodreads node --env-file=.env.local --import ./tests/support/resolve.mts evals/real-readers/run.mts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CatalogFacts } from "../judge/catalog";
import { StopScoringError } from "../judge/errors";
import { scoringLimit, spendSummary } from "../judge/spend";
import { accuracy, BASELINE_MARGIN, baselineAccuracy, donorFor, knownSplit, pairedDifference, PASS, permutationP, readerPoints, scramble, verdicts, type Accuracy, type ReaderGrades } from "./score";
import { judgeSets } from "./sample";

// A bad MAX_USD stops here, before anything is paid for.
scoringLimit();
import { judgeCase, type Grade } from "../judge/judge";

const dir = (process.env.READERS_DATA || path.join(os.homedir(), "goodreads")).replace(/^~(?=$|\/)/, os.homedir());
// Judge answers (which can quote the readers' titles) are remembered next to the data, never inside the repo (3.19).
process.env.EVAL_CACHE_DIR ||= path.join(dir, "cache");
const samplePath = path.join(dir, "real-readers-sample.json");
if (!existsSync(samplePath)) throw new Error(`No sample at ${samplePath}: run evals/real-readers/sample.mts first`);
const nReaders = Number(process.env.READERS ?? 30);
const nWrong = Number(process.env.WRONG ?? 15);
if (!Number.isInteger(nReaders) || nReaders < 1 || nReaders > 30) throw new Error("READERS must be 1–30");
if (!Number.isInteger(nWrong) || nWrong < 0 || nWrong > nReaders || nWrong === 1) throw new Error("WRONG must be 0, or 2 up to READERS");

interface HiddenBook { bookId: string; title: string; author: string; ratingsCount: number; averageRating: number; sameAuthorAsProfile: boolean; facts: CatalogFacts }
interface Reader { id: string; brief: string; loved: HiddenBook[]; disliked: HiddenBook[] }
const sample = JSON.parse(readFileSync(samplePath, "utf8")) as { test: Reader[] };
const readers = sample.test.slice(0, nReaders);
const NO_CHECKS = { hardRules: [], strong: [], weighed: [], nonObviousRequired: false };

// Grades one reader's hidden books against a brief (their own, or another reader's).
async function grade(reader: Reader, brief: string): Promise<ReaderGrades> {
  const out: ReaderGrades = { loved: reader.loved.map(() => null), disliked: reader.disliked.map(() => null) };
  for (const set of judgeSets(reader.id, reader.loved, reader.disliked)) {
    try {
      const score = await judgeCase({ brief, checks: NO_CHECKS, picks: set.map((s) => ({ title: s.book.title, author: s.book.author, card: "", facts: s.book.facts })) });
      set.forEach((s, i) => { out[s.kind][s.index] = score.picks[i].relevance as Grade; });
    } catch (err) {
      if (err instanceof StopScoringError) throw err;
      // A failed call leaves those pairs unscored (counted below), not wrong.
      console.warn(`  a judge call failed for reader ${reader.id.slice(0, 6)}…: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return out;
}

const right: ReaderGrades[] = [];
const wrongPair: { right: ReaderGrades[]; wrong: ReaderGrades[] } = { right: [], wrong: [] };
try {
  for (const [i, r] of readers.entries()) {
    right.push(await grade(r, r.brief));
    console.log(`reader ${i + 1}/${readers.length} graded · ${spendSummary()}`);
  }
  for (let i = 0; i < nWrong; i++) {
    const donor = readers[donorFor(i, nWrong)];
    wrongPair.right.push(right[i]);
    wrongPair.wrong.push(await grade(readers[i], donor.brief));
    console.log(`wrong-reader ${i + 1}/${nWrong} graded · ${spendSummary()}`);
  }
} catch (err) {
  if (!(err instanceof StopScoringError)) throw err;
  console.error(`\nStopped: ${err.message}\nSpend: ${spendSummary()}\nAnswers so far are remembered; rerun to continue.`);
  process.exit(1);
}

const pct = (x: number) => `${(100 * x).toFixed(0)}%`;
const range = (a: { low: number | null; high: number | null }) => (a.low === null ? "too few readers for a range" : `95% range ${pct(a.low)} to ${pct(a.high!)}`);
const acc = accuracy(right);
const scrambled = scramble(right);
const pValue = permutationP(right, acc.score);
const wrong = nWrong ? { right: accuracy(wrongPair.right), wrong: accuracy(wrongPair.wrong) } : null;
const paired = nWrong ? pairedDifference(wrongPair.right, wrongPair.wrong) : null;
const v = verdicts(acc, scrambled, wrong);
const unscored = readers.length * 3 - acc.pairs;
const pairs = (f: (b: HiddenBook) => number | null) => readers.map((r) => r.loved.map((b, k) => ({ loved: f(b), disliked: f(r.disliked[k]) })));
const baselines = {
  "Goodreads rating count": baselineAccuracy(pairs((b) => b.ratingsCount)),
  "Goodreads average rating": baselineAccuracy(pairs((b) => b.averageRating || null)),
  "Hardcover reader count": baselineAccuracy(pairs((b) => b.facts.hardcoverReaders ?? null)),
};
const scoredPairs = readers.flatMap((r, i) => r.loved.map((b, k) => ({ point: readerPoints({ loved: [right[i].loved[k]], disliked: [right[i].disliked[k]] })[0], loved: b, disliked: r.disliked[k] }))).filter((p) => p.point !== undefined);
const split = knownSplit(scoredPairs.map((p) => ({ point: p.point, lovedCount: p.loved.ratingsCount, dislikedCount: p.disliked.ratingsCount })));
const authorGroup = (f: (p: (typeof scoredPairs)[number]) => boolean) => {
  const g = scoredPairs.filter(f);
  return g.length ? `${pct(g.reduce((a, p) => a + p.point, 0) / g.length)} (${g.length})` : "– (0)";
};
const mark = (b: boolean | null, tooFew = "too few readers to tell") => (b === null ? tooFew : b ? "PASS" : "MISS");
const incomplete = unscored > 0 ? ` · INCOMPLETE: ${unscored} pairs unscored, rerun before reading (answers are remembered)` : "";
const best = Math.max(...Object.values(baselines).map((b) => (Number.isFinite(b.score) ? b.score : 0)));

console.log(`\nReal-reader check (D3b): ${readers.length} readers, ${acc.pairs} pairs (${acc.ties} ties)${incomplete}`);
console.log("\nPass marks (set before the data was opened):");
console.log(`  Right reader:    ${pct(acc.score)} · ${range(acc)} · mark ≥ ${pct(PASS.rightReader)} with the range above 50% · ${mark(v.rightReader)}`);
console.log(`  Scramble test:   ${pct(scrambled)} · mark 40% to 60% · ${mark(v.scramble)} (proves the scorer is symmetric; see the chance check below)`);
console.log(wrong
  ? `  Personalization: right reader ${pct(wrong.right.score)} vs wrong reader ${pct(wrong.wrong.score)} on the same ${nWrong} readers · mark: right above wrong · ${mark(v.personalization)}`
  : "  Personalization: not run (WRONG=0)");
console.log("\nReported (added before any grading, plan section \"Additions before the run\"):");
console.log(`  Better than chance: ${pValue < 0.05 ? "yes" : "not shown"} (shuffled labels scored this well ${(100 * pValue).toFixed(1)}% of the time)`);
console.log(`  Popularity baselines (higher = loved): ${Object.entries(baselines).map(([k, b]) => `${k} ${Number.isFinite(b.score) ? pct(b.score) : "–"}`).join(" · ")}`);
console.log(`    ${acc.score - best > BASELINE_MARGIN ? "The judge beats every baseline by more than 5 points." : "Within 5 points of a baseline: NOT SHOWN TO BEAT POPULARITY, whatever the pass marks say."}`);
if (paired) console.log(`  Personalization, paired: right minus wrong ${(100 * paired.diff).toFixed(0)} points · ${range(paired)} · ${paired.low !== null && paired.low > 0 ? "shown" : "NOT SHOWN (the range includes 0)"}`);
console.log(`  Same author as a profile book: ${authorGroup((p) => p.loved.sameAuthorAsProfile || p.disliked.sameAuthorAsProfile)} · new authors only: ${authorGroup((p) => !p.loved.sameAuthorAsProfile && !p.disliked.sameAuthorAsProfile)}`);
console.log(`  Lesser-known pairs: ${split.lesserKnown.pairs ? pct(split.lesserKnown.score) : "–"} (${split.lesserKnown.pairs}) · well-known: ${split.wellKnown.pairs ? pct(split.wellKnown.score) : "–"} (${split.wellKnown.pairs}) · mixed: ${split.mixed.pairs ? pct(split.mixed.score) : "–"} (${split.mixed.pairs}) · split at the median edition rating count, ${split.median.toLocaleString()}`);
console.log(`\nSpend: ${spendSummary()}`);

writeFileSync(path.join(dir, `real-readers-results-${readers.length}.json`), JSON.stringify({ readers: readers.length, wrong: nWrong, accuracy: acc, scrambled, pValue, baselines, paired, wrongReader: wrong, verdicts: v, split, grades: right, wrongGrades: wrongPair.wrong }, null, 2));
console.log(`Wrote real-readers-results-${readers.length}.json next to the data (outside the repo)`);
