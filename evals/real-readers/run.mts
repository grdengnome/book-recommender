// The real-reader check, paid part (D3b plan, steps 4–5; decision 3.19). For each test reader the
// judge reads their profile brief and grades their 6 hidden books (in two sets of 3, loved and
// disliked mixed, never told which is which). Then: pair accuracy with a 95% range, the scramble
// test, the wrong-reader test, and the lesser-known vs well-known split, against the plan's pass
// marks. Judge answers are remembered, so a rerun or the full run after the smoke test only pays
// for new questions.
//
//   Smoke test (3 readers, no wrong-reader test, about $0.30):
//   READERS=3 WRONG=0 MAX_USD=1 READERS_DATA=/workspaces/goodreads node --env-file=.env.local --import ./tests/support/resolve.mts evals/real-readers/run.mts
//   Full run (30 readers, 15 of them also with a wrong profile):
//   READERS=30 WRONG=15 MAX_USD=5 READERS_DATA=/workspaces/goodreads node --env-file=.env.local --import ./tests/support/resolve.mts evals/real-readers/run.mts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CatalogFacts } from "../judge/catalog";
import { StopScoringError } from "../judge/errors";
import { scoringLimit, spendSummary } from "../judge/spend";
import { accuracy, donorFor, knownSplit, PASS, readerPoints, scramble, verdicts, type Accuracy, type ReaderGrades } from "./score";
import { judgeSets } from "./sample";

// A bad MAX_USD stops here, before anything is paid for.
scoringLimit();
import { judgeCase, type Grade } from "../judge/judge";

const dir = (process.env.READERS_DATA || path.join(os.homedir(), "goodreads")).replace(/^~(?=$|\/)/, os.homedir());
const samplePath = path.join(dir, "real-readers-sample.json");
if (!existsSync(samplePath)) throw new Error(`No sample at ${samplePath}: run evals/real-readers/sample.mts first`);
const nReaders = Number(process.env.READERS ?? 30);
const nWrong = Number(process.env.WRONG ?? 15);
if (!Number.isInteger(nReaders) || nReaders < 1 || nReaders > 30) throw new Error("READERS must be 1–30");
if (!Number.isInteger(nWrong) || nWrong < 0 || nWrong > nReaders || nWrong === 1) throw new Error("WRONG must be 0, or 2 up to READERS");

interface HiddenBook { bookId: string; title: string; author: string; ratingsCount: number; facts: CatalogFacts }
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
const range = (a: Accuracy) => (a.low === null ? "too few readers for a range" : `95% range ${pct(a.low)} to ${pct(a.high!)}`);
const acc = accuracy(right);
const scrambled = scramble(right);
const wrong = nWrong ? { right: accuracy(wrongPair.right), wrong: accuracy(wrongPair.wrong) } : null;
const v = verdicts(acc, scrambled, wrong);
const unscored = readers.length * 3 - acc.pairs;
const split = knownSplit(readers.flatMap((r, i) => readerPoints(right[i]).length === r.loved.length
  ? r.loved.map((b, k) => ({ point: readerPoints(right[i])[k], lovedCount: b.ratingsCount, dislikedCount: r.disliked[k].ratingsCount }))
  : []));
const mark = (b: boolean | null, tooFew = "too few readers to tell") => (b === null ? tooFew : b ? "PASS" : "MISS");

console.log(`\nReal-reader check (D3b): ${readers.length} readers, ${acc.pairs} pairs (${acc.ties} ties; ${unscored} unscored)`);
console.log(`Right reader:     ${pct(acc.score)} · ${range(acc)} · mark ≥ ${pct(PASS.rightReader)} with the range above 50% · ${mark(v.rightReader)}`);
console.log(`Scramble test:    ${pct(scrambled)} · mark 40% to 60% · ${mark(v.scramble)}`);
console.log(wrong
  ? `Personalization:  right reader ${pct(wrong.right.score)} vs wrong reader ${pct(wrong.wrong.score)} on the same ${nWrong} readers · mark: right above wrong · ${mark(v.personalization)}`
  : "Personalization:  not run (WRONG=0)");
console.log(`Lesser-known pairs: ${split.lesserKnown.pairs ? pct(split.lesserKnown.score) : "–"} (${split.lesserKnown.pairs}) · well-known: ${split.wellKnown.pairs ? pct(split.wellKnown.score) : "–"} (${split.wellKnown.pairs}) · mixed: ${split.mixed.pairs ? pct(split.mixed.score) : "–"} (${split.mixed.pairs}) · median Goodreads ratings ${split.median.toLocaleString()} (reported, not pass/fail)`);
console.log(`Spend: ${spendSummary()}`);

writeFileSync(path.join(dir, `real-readers-results-${readers.length}.json`), JSON.stringify({ readers: readers.length, wrong: nWrong, accuracy: acc, scrambled, wrongReader: wrong, verdicts: v, split, grades: right, wrongGrades: wrongPair.wrong }, null, 2));
console.log(`Wrote real-readers-results-${readers.length}.json next to the data (outside the repo)`);
