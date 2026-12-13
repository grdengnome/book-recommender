// The judge bake-off (docs/quality/judge-bakeoff-plan.md, frozen Dec 12). Runs versions of the
// judge side by side on the same readers and pairs, each with the wrong-reader check, and prints
// them against the plan's pass marks.
//   A = today's judge · B = sharper grades and dislikes · C = pairwise (both orders)
//   D = C plus the dislikes guidance (docs/quality/judge-hybrid-plan.md: the final attempt)
//   Hybrid screen: ARMS=A,C,D SET=test (A and C are remembered, so only D is paid for)
//
//   Stage 1, screen (practice set; A's answers are remembered from D3b, so A is free; B, C and D get
//   the wrong-reader check on all 30, A keeps D3b's 15):
//   ARMS=A,B,C SET=test MAX_USD=8 READERS_DATA=/workspaces/goodreads node --env-file=.env.local --import ./tests/support/resolve.mts evals/real-readers/bakeoff.mts
//   Stage 2, confirm (fresh readers; run sample.mts with RESERVE=1 first):
//   ARMS=A,<every version that advanced> SET=reserve MAX_USD=… READERS_DATA=… (same command)
//
// Smoke test first: add READERS=3. Answers are remembered, so the full run reuses the smoke test's.
import { createReadStream, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import os from "node:os";
import path from "node:path";
import type { CatalogFacts } from "../judge/catalog";
import { StopScoringError } from "../judge/errors";
import { scoringLimit, spendSummary } from "../judge/spend";
import { averageWithout } from "./diagnose";
import { judgeSets } from "./sample";
import { accuracyFromPoints, baselineAccuracy, confirmVerdict, donorFor, knownSplit, pairedDifferenceFromPoints, pairPoint, screenVerdict, type ArmResult } from "./score";

// A bad MAX_USD stops here, before anything is paid for.
scoringLimit();
import { judgeCase, type Grade } from "../judge/judge";
import { judgePair } from "../judge/pairwise";

const dir = (process.env.READERS_DATA || path.join(os.homedir(), "goodreads")).replace(/^~(?=$|\/)/, os.homedir());
process.env.EVAL_CACHE_DIR ||= path.join(dir, "cache");
const set = process.env.SET ?? "test";
if (set !== "test" && set !== "reserve") throw new Error("SET must be test or reserve");
const arms = (process.env.ARMS ?? "A,B,C").split(",").map((a) => a.trim().toUpperCase());
if (!arms.length || arms.some((a) => !["A", "B", "C", "D"].includes(a))) throw new Error("ARMS must list A, B, C and/or D");
const file = path.join(dir, set === "test" ? "real-readers-sample.json" : "real-readers-reserve.json");
if (!existsSync(file)) throw new Error(`Not found: ${file}${set === "reserve" ? " (run sample.mts with RESERVE=1 first)" : ""}`);

interface Book { bookId: string; title: string; author: string; ratingsCount: number; averageRating: number; facts: CatalogFacts }
interface Reader { id: string; brief: string; loved: Book[]; disliked: Book[] }
const all = (JSON.parse(readFileSync(file, "utf8")) as { test: Reader[] }).test.slice(0, 30);
const nReaders = Number(process.env.READERS ?? all.length);
// The wrong-reader check: on all readers, except today's judge (A) in the screen, which keeps D3b's
// 15 (remembered, free; no screen check needs it). Amendment 1.
const wrongFor = (arm: string) => Number(process.env.WRONG ?? (set === "test" && arm === "A" ? Math.min(15, nReaders) : nReaders));
const nWrong = wrongFor("B");
if (!Number.isInteger(nReaders) || nReaders < 1 || nReaders > all.length) throw new Error(`READERS must be 1–${all.length}`);
for (const a of arms) { const w = wrongFor(a); if (!Number.isInteger(w) || w < 0 || w > nReaders || w === 1) throw new Error("WRONG must be 0, or 2 up to READERS"); }
const readers = all.slice(0, nReaders);
const NO_CHECKS = { hardRules: [], strong: [], weighed: [], nonObviousRequired: false };
// Position bias for the pairwise versions (C, D): for each answer with the right profile, did the book shown first win?
const firstShown: Record<string, boolean[]> = {};

// One reader's pair points under one version and one brief (null = a failed call, unscored).
async function points(arm: string, reader: Reader, brief: string): Promise<Array<number | null>> {
  const n = Math.min(reader.loved.length, reader.disliked.length);
  if (arm === "C" || arm === "D") {
    const out: Array<number | null> = [];
    for (let k = 0; k < n; k++) {
      try {
        const p = await judgePair(brief, reader.loved[k], reader.disliked[k], arm === "D" ? "dislikes" : "plain");
        if (brief === reader.brief) (firstShown[arm] ??= []).push(...p.firstShownWon);
        out.push(p.point);
      } catch (err) {
        if (err instanceof StopScoringError) throw err;
        console.warn(`  a pairwise call failed: ${err instanceof Error ? err.message : String(err)}`);
        out.push(null);
      }
    }
    return out;
  }
  const grades = { loved: reader.loved.map((): Grade | null => null), disliked: reader.disliked.map((): Grade | null => null) };
  for (const s of judgeSets(reader.id, reader.loved, reader.disliked)) {
    try {
      const score = await judgeCase({ brief, checks: NO_CHECKS, instructions: arm === "B" ? "sharper" : "default", picks: s.map((x) => ({ title: x.book.title, author: x.book.author, card: "", facts: x.book.facts })) });
      s.forEach((x, i) => { grades[x.kind][x.index] = score.picks[i].relevance as Grade; });
    } catch (err) {
      if (err instanceof StopScoringError) throw err;
      console.warn(`  a judge call failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return Array.from({ length: n }, (_, k) => pairPoint(grades.loved[k], grades.disliked[k]));
}

const results: Record<string, { right: Array<Array<number | null>>; wrong: Array<Array<number | null>> }> = {};
try {
  for (const arm of arms) {
    const right: Array<Array<number | null>> = [], wrong: Array<Array<number | null>> = [];
    for (const [i, r] of readers.entries()) {
      right.push(await points(arm, r, r.brief));
      console.log(`[${arm}] reader ${i + 1}/${readers.length} · ${spendSummary()}`);
    }
    const w = wrongFor(arm);
    for (let i = 0; i < w; i++) {
      wrong.push(await points(arm, readers[i], readers[donorFor(i, w)].brief));
      console.log(`[${arm}] wrong-reader ${i + 1}/${w} · ${spendSummary()}`);
    }
    results[arm] = { right, wrong };
  }
} catch (err) {
  if (!(err instanceof StopScoringError)) throw err;
  console.error(`\nStopped: ${err.message}\nSpend: ${spendSummary()}\nAnswers so far are remembered; rerun to continue.`);
  process.exit(1);
}

const scored = (pts: Array<Array<number | null>>) => pts.map((r) => r.filter((p): p is number => p !== null)).filter((r) => r.length);
const armResult = (arm: string): ArmResult => {
  const { right, wrong } = results[arm];
  const flat = scored(right).flat();
  return {
    accuracy: accuracyFromPoints(scored(right)),
    ties: flat.length ? flat.filter((p) => p === 0.5).length / flat.length : 0,
    paired: wrong.length ? pairedDifferenceFromPoints(right.slice(0, wrong.length), wrong) : null,
  };
};
const pct = (x: number) => `${(100 * x).toFixed(0)}%`;
const pts = (x: number) => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(0)} points`;
const range = (a: { low: number | null; high: number | null }, f = pct) => (a.low === null ? "too few readers for a range" : `range ${f(a.low)} to ${f(a.high!)}`);
const unscored = (arm: string) => results[arm].right.flat().filter((p) => p === null).length + results[arm].wrong.flat().filter((p) => p === null).length;

const pairs = readers.reduce((n, r) => n + Math.min(r.loved.length, r.disliked.length), 0);
console.log(`\nJudge bake-off · ${set === "test" ? "stage 1, screen (practice set)" : "stage 2, confirm (fresh readers)"} · ${readers.length} readers, ${pairs} pairs · wrong-reader check: ${arms.map((a) => `${a} ${wrongFor(a)}`).join(", ")}`);
const control = arms.includes("A") ? armResult("A") : null;
for (const arm of arms) {
  const r = armResult(arm);
  const name = { A: "A today's judge", B: "B sharper grades + dislikes", C: "C pairwise", D: "D pairwise + dislikes (final attempt)" }[arm];
  console.log(`\n${name}${unscored(arm) ? ` · INCOMPLETE: ${unscored(arm)} pairs unscored, rerun before reading` : ""}`);
  const pairwise = arm === "C" || arm === "D";
  console.log(`  Right reader: ${pct(r.accuracy.score)} (${range(r.accuracy)}) · ${pairwise ? "contradictions" : "ties"}: ${pct(r.ties)}`);
  const fs = firstShown[arm] ?? [];
  if (pairwise && fs.length) console.log(`  Position bias: the book shown first won ${pct(fs.filter(Boolean).length / fs.length)} of answers (50% = none)`);
  // Reported, not pass/fail (the plan): pairs where both books are lesser-known vs both well-known.
  const split = knownSplit(readers.flatMap((rd, i) => results[arm].right[i].map((p, k) => ({ p, lovedCount: rd.loved[k].ratingsCount, dislikedCount: rd.disliked[k].ratingsCount })).filter((x) => x.p !== null).map((x) => ({ point: x.p!, lovedCount: x.lovedCount, dislikedCount: x.dislikedCount }))));
  console.log(`  Lesser-known pairs ${split.lesserKnown.pairs ? pct(split.lesserKnown.score) : "–"} (${split.lesserKnown.pairs}) · well-known ${split.wellKnown.pairs ? pct(split.wellKnown.score) : "–"} (${split.wellKnown.pairs}) · mixed ${split.mixed.pairs ? pct(split.mixed.score) : "–"} (${split.mixed.pairs})`);
  if (r.paired) console.log(`  Right minus wrong reader: ${pts(r.paired.diff)} (${range(r.paired, pts)})`);
  if (arm !== "A" && unscored(arm)) console.log("  Verdict: can't tell until every pair is scored (rerun; answers are remembered)");
  else if (arm !== "A") {
    if (set === "test") {
      const v = control ? screenVerdict(r, control.accuracy, pairwise) : { advances: null, reasons: ["run with A to compare"] };
      console.log(`  Screen: ${v.advances === null ? "can't tell" : v.advances ? "ADVANCES" : "does not advance"} · ${v.reasons.join(" · ")}`);
    } else {
      if (!control) { console.log("  Confirmation: run with A on the same pairs (amendment 2)"); continue; }
      const v = confirmVerdict(r, control, pairwise);
      console.log(`  Confirmation: ${v.confirmed === null ? "can't tell" : v.confirmed ? "CONFIRMED" : "NOT CONFIRMED"} · ${v.reasons.join(" · ")}`);
      if (v.controlAlsoPersonalizes) console.log("  Note: today's judge ALSO personalizes on these readers (range above zero): D3b's miss may have been noise; replacing it is Grim's call.");
    }
  }
}

// The fair crowd baseline, a reference line (each reader's own rating taken out of the average).
const interactions = path.join(dir, "goodreads_interactions_mystery_thriller_crime.json.gz");
if (existsSync(interactions) && readers.length >= 10) {
  const wanted = new Map(readers.map((r) => [r.id, new Set([...r.loved, ...r.disliked].map((b) => b.bookId))]));
  const own = new Map<string, number>();
  for await (const line of createInterface({ input: createReadStream(interactions).pipe(createGunzip()), crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    const rec = JSON.parse(line) as { user_id?: string; book_id?: string; rating?: number };
    if (rec.user_id && rec.book_id && wanted.get(rec.user_id)?.has(rec.book_id)) own.set(`${rec.user_id}:${rec.book_id}`, Number(rec.rating));
  }
  const fair = (r: Reader, b: Book) => { const s = own.get(`${r.id}:${b.bookId}`); return s ? averageWithout(b.averageRating, b.ratingsCount, s) : null; };
  const base = baselineAccuracy(readers.map((r) => r.loved.slice(0, Math.min(r.loved.length, r.disliked.length)).map((b, k) => ({ loved: fair(r, b), disliked: fair(r, r.disliked[k]) }))));
  console.log(`\nReference line: the fair crowd baseline (higher Goodreads average, reader's own rating removed) ${pct(base.score)}`);
}
console.log(`\nSpend: ${spendSummary()}`);
const out = path.join(dir, `judge-bakeoff-${set}-${readers.length}.json`);
writeFileSync(out, JSON.stringify({ set, arms, readers: readers.length, wrong: nWrong, results, summary: Object.fromEntries(arms.map((a) => [a, armResult(a)])) }, null, 2));
console.log(`Wrote ${path.basename(out)} next to the data (outside the repo)`);
