// Calibrates the judge before its scores count (decision 3.8): it grades planted picks for readers
// in profile-v1 and must put enough of them in the expected bucket. Two sets (evals/calibration/):
//   judge-calibration (default)  10 clear misses and clear greats; pass mark 9. About $0.20.
//   judge-close-calls            15 close calls and lesser-known great fits; pass mark 13
//                                (decision 3.21). About $0.40 a round ($0.79 for two on Dec 7).
// REPEAT grades every pick that many times, afresh (default: the set's `rounds`, 2 for close calls):
// every round must reach the pass mark, and the printout shows how often the judge gave the same
// grade twice and the misses by kind. Writes evals/results/calibration.json (the
// default set) or calibration-<set>.json, which the scorecard shows.
//
//   node --env-file=.env.local --import ./tests/support/resolve.mts evals/calibrate.mts
//   CAL_SET=judge-close-calls REPEAT=2 MAX_USD=1 node --env-file=.env.local --import ./tests/support/resolve.mts evals/calibrate.mts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderBrief } from "@/lib/engine/profile/renderBrief";
import { modelFor } from "@/lib/ai/gateway";
import type { TasteProfile } from "@/lib/contracts/tasteProfile";
import { lookupFacts } from "./judge/catalog";
import { StopScoringError } from "./judge/errors";
import { scoringLimit, spendSummary } from "./judge/spend";
import { DEFAULT_SET, inBucket, requiredRounds, resultFile, summarize, validSetName, type CalibrationSet } from "./judge/calibration";

// A bad MAX_USD or setting stops here, before anything is paid for or any result file is written.
scoringLimit();
import { JUDGE_VERSION, judgeCase, type CaseChecks, type Grade } from "./judge/judge";
import { assertTuningOnly, loadSet } from "./sets.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const setName = process.env.CAL_SET || DEFAULT_SET;
if (!validSetName(setName)) throw new Error(`CAL_SET must be a set name like judge-close-calls (got "${setName}")`);
const setPath = path.join(HERE, "calibration", `${setName}.json`);
if (!existsSync(setPath)) throw new Error(`No calibration set "${setName}" in evals/calibration/`);
const set = JSON.parse(readFileSync(setPath, "utf8")) as CalibrationSet;
const repeat = Number(process.env.REPEAT ?? requiredRounds(set));
if (!Number.isInteger(repeat) || repeat < 1 || repeat > 3) throw new Error(`REPEAT must be 1, 2 or 3 (got "${process.env.REPEAT}")`);
if (repeat < requiredRounds(set)) console.warn(`Note: ${setName} needs ${requiredRounds(set)} rounds to pass; with REPEAT=${repeat} it can't.`);
// Calibration measures the judge itself, so it always asks afresh, never from remembered answers.
process.env.NO_CACHE = "1";
assertTuningOnly("profile-v1", "calibrate.mts");
const { cases } = loadSet("profile-v1", { tool: "calibrate.mts" }) as {
  cases: Array<{ id: string; profile: TasteProfile; checks: CaseChecks }>;
};
for (const item of set.items) if (!cases.some((x) => x.id === item.caseId)) throw new Error(`Unknown caseId ${item.caseId}`);

// Facts are looked up once and shared by every round, so rounds differ only by the judge.
const facts = [];
for (const item of set.items) facts.push(await lookupFacts(item.title, item.author));

const grades: Array<Array<Grade | null>> = [];
const results: Array<Record<string, unknown>> = [];
try {
  for (let round = 1; round <= repeat; round++) {
    if (repeat > 1) console.log(`\nRound ${round} of ${repeat}`);
    const roundGrades: Array<Grade | null> = [];
    for (const [i, item] of set.items.entries()) {
      const c = cases.find((x) => x.id === item.caseId)!;
      let relevance: Grade | null = null;
      let reason: string;
      try {
        const score = await judgeCase({ brief: renderBrief(c.profile), checks: c.checks, picks: [{ title: item.title, author: item.author, card: "", facts: facts[i] }] });
        relevance = score.picks[0].relevance;
        reason = score.picks[0].relevanceReason;
      } catch (err) {
        if (err instanceof StopScoringError) throw err;
        // One failed call doesn't throw away the rest of the paid run; it counts as a miss.
        reason = `not scored: ${err instanceof Error ? err.message : String(err)}`;
      }
      roundGrades.push(relevance);
      const correct = inBucket(item.expect, relevance);
      results.push({ round, ...item, relevance, correct, reason });
      console.log(`${correct ? "ok  " : "MISS"} ${item.caseId} "${item.title}": expected ${item.expect}, judged ${relevance ?? reason}`);
    }
    grades.push(roundGrades);
  }
} catch (err) {
  if (!(err instanceof StopScoringError)) throw err;
  // Nothing is saved: a partial calibration would read as a result.
  console.error(`\nStopped: ${err.message}\nSpend: ${spendSummary()}`);
  process.exit(1);
}

const s = summarize(set, grades);
mkdirSync(path.join(HERE, "results"), { recursive: true });
writeFileSync(
  path.join(HERE, "results", resultFile(setName)),
  JSON.stringify({ set: setName, model: modelFor("evalJudge"), judgeVersion: JUDGE_VERSION, correct: s.correct, total: s.total, passAt: s.passAt, passed: s.passed, roundsShort: s.roundsShort, correctByRound: s.correctByRound, sameGrade: s.sameGrade, sameBucket: s.sameBucket, byKind: s.byKind, results }, null, 2),
);
const rounds = repeat > 1 ? ` (rounds: ${s.correctByRound.join(", ")}; every round must reach ${s.passAt})` : ` (pass mark ${s.passAt})`;
const verdict = s.roundsShort ? `NOT PASSED: this set needs ${requiredRounds(set)} rounds` : s.passed ? "PASSED" : "FAILED: don't trust its scores yet";
console.log(`\nJudge calibration, ${setName}: ${s.correct}/${s.total}${rounds} ${verdict}`);
if (Object.keys(s.byKind).length > 1) console.log(`Right by kind (all rounds): ${Object.entries(s.byKind).map(([k, v]) => `${k} ${v.right}/${v.total}`).join(" · ")}`);
if (s.sameGrade !== null) console.log(`Same grade every round: ${s.sameGrade}/${s.total} · same bucket every round: ${s.sameBucket}/${s.total}`);
console.log(`Spend: ${spendSummary()}`);
