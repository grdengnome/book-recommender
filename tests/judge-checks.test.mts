// Checks on the judge itself (sweep S11, decision 3.21; PR D3a): the close-call calibration set,
// the second judge's seeded sample and its chance-adjusted agreement, and the count of checks the
// judge left unanswered. Each check is shown able to fail with a planted mistake.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { agreementLine, agreementOf, cohensKappa, KAPPA_BAR, sampleReaders, SECOND_JUDGE_DEFAULT, SECOND_JUDGE_READERS, type Pair } from "../evals/judge/agreement";
import { calibrationLine, inBucket, passMark, requiredRounds, resultFile, summarize, validSetName, type CalibrationSet } from "../evals/judge/calibration";
import { align, type CaseScore, type Grade, type PickScore } from "../evals/judge/judge";
import { judgeAgreement, scorecard, type ScoredCase } from "../evals/judge/scorecard";
import { seeded } from "../evals/judge/compare";

const EVALS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "evals");
const closeCalls = JSON.parse(readFileSync(path.join(EVALS, "calibration", "judge-close-calls.json"), "utf8")) as CalibrationSet;
const extremes = JSON.parse(readFileSync(path.join(EVALS, "calibration", "judge-calibration.json"), "utf8")) as CalibrationSet;
const readers = (JSON.parse(readFileSync(path.join(EVALS, "cases", "profile-v1.json"), "utf8")) as { cases: Array<{ id: string }> }).cases.map((c) => c.id);

// --- The close-call calibration set -------------------------------------------------------------

test("the close-call set is 5 near-misses, 5 just-fits and 5 lesser-known fits, with a pass mark of 13", () => {
  assert.equal(closeCalls.set, "judge-close-calls");
  assert.equal(closeCalls.items.length, 15);
  assert.equal(passMark(closeCalls), 13);
  assert.equal(requiredRounds(closeCalls), 2);
  assert.equal(requiredRounds(extremes), 1);
  const kinds = new Map<string, number>();
  for (const it of closeCalls.items) {
    kinds.set(it.kind!, (kinds.get(it.kind!) ?? 0) + 1);
    assert.ok(readers.includes(it.caseId), `${it.title}: reader ${it.caseId} is in profile-v1`);
    // A near-miss expects fail or weak; the other two kinds expect good or excellent.
    assert.equal(it.expect, it.kind === "near-miss" ? "wrong" : "great", `${it.title}: expectation matches its kind`);
    assert.ok(it.why.trim(), `${it.title} says why`);
  }
  assert.deepEqual(Object.fromEntries(kinds), { "near-miss": 5, "just-fits": 5, "lesser-known": 5 });
  // No pick is already in the extremes set for the same reader.
  for (const it of closeCalls.items) assert.ok(!extremes.items.some((e) => e.caseId === it.caseId && e.title === it.title), `${it.title} is new`);
  // The old set keeps its pass mark (9 of 10) and its file name.
  assert.equal(passMark(extremes), 9);
  assert.equal(resultFile("judge-calibration"), "calibration.json");
  assert.equal(resultFile("judge-close-calls"), "calibration-judge-close-calls.json");
});

test("a judge that calls everything good fails the close-call set (planted mistake)", () => {
  const allGood = closeCalls.items.map((): Grade => "good");
  const s = summarize(closeCalls, [allGood, allGood]);
  assert.equal(s.correct, 10); // only the 10 good+ picks land
  assert.equal(s.passed, false);
  // And one that calls everything weak gets only the 5 near-misses.
  const allWeak = closeCalls.items.map((): Grade => "weak");
  assert.equal(summarize(closeCalls, [allWeak, allWeak]).correct, 5);
});

test("a judge that gets every close call right passes; with two rounds, both must reach the mark", () => {
  const right = closeCalls.items.map((it): Grade => (it.expect === "great" ? "excellent" : "weak"));
  assert.equal(summarize(closeCalls, [right, right]).passed, true);
  // One round can't pass a set that needs two (PR review): it says so instead of "passed".
  const once = summarize(closeCalls, [right]);
  assert.equal(once.passed, false);
  assert.equal(once.roundsShort, true);
  assert.match(calibrationLine("Close calls", { model: "m", judgeVersion: "v", ...once }, "m", "v", "x"), /NOT PASSED: too few rounds/);
  // The old one-round set still passes in one round.
  assert.equal(summarize(extremes, [extremes.items.map((it): Grade => (it.expect === "great" ? "good" : "fail"))]).passed, true);
  // Round 2 flips three good picks to weak: 12/15, so the set fails although round 1 passed.
  const wobbly = right.map((g, i) => (i >= 5 && i < 8 ? ("weak" as Grade) : g));
  const two = summarize(closeCalls, [right, wobbly]);
  assert.deepEqual(two.correctByRound, [15, 12]);
  assert.equal(two.correct, 12);
  assert.equal(two.passed, false);
  assert.equal(two.sameGrade, 12);
  assert.equal(two.sameBucket, 12);
  // Same bucket but a different grade counts as steady in bucket, not in grade.
  const regraded = right.map((g) => (g === "excellent" ? ("good" as Grade) : g));
  const steady = summarize(closeCalls, [right, regraded]);
  assert.equal(steady.passed, true);
  assert.equal(steady.sameBucket, 15);
  assert.equal(steady.sameGrade, 5);
});

test("a judge that underrates lesser-known books shows it by kind, even when it passes (planted bias)", () => {
  // It downgrades 2 of the 5 lesser-known great fits each round: 13/15 in both rounds, a pass,
  // but the misses all sit in one kind, which is what sweep S11 exists to catch.
  let missed = 0;
  const biased = closeCalls.items.map((it): Grade => (it.expect === "wrong" ? "weak" : it.kind === "lesser-known" && missed++ < 2 ? "weak" : "good"));
  const s = summarize(closeCalls, [biased, biased]);
  assert.equal(s.passed, true);
  assert.deepEqual(s.byKind, { "near-miss": { right: 10, total: 10 }, "just-fits": { right: 10, total: 10 }, "lesser-known": { right: 6, total: 10 } });
  assert.match(calibrationLine("Close calls", { model: "m", judgeVersion: "v", ...s }, "m", "v", "x"), /by kind: near-miss 10\/10, just-fits 10\/10, lesser-known 6\/10$/);
});

test("a calibration set is named, never given as a path", () => {
  assert.equal(validSetName("judge-close-calls"), true);
  assert.equal(validSetName("../cases/profile-v1"), false);
  assert.equal(validSetName("/etc/passwd"), false);
});

test("an unscored pick counts as a miss and isn't called steady", () => {
  assert.equal(inBucket("wrong", null), false);
  assert.equal(inBucket("great", null), false);
  const right = closeCalls.items.map((it): Grade | null => (it.expect === "great" ? "good" : "fail"));
  right[0] = null;
  const s = summarize(closeCalls, [right, right]);
  assert.equal(s.correct, 14);
  assert.equal(s.sameGrade, 14);
});

test("the scorecard's calibration line says not run, stale, or the result with its rounds", () => {
  const ok = { model: "m", judgeVersion: "v", correct: 14, total: 15, passed: true, correctByRound: [14, 15], sameGrade: 13 };
  assert.match(calibrationLine("Close calls", null, "m", "v", "run it"), /Close calls: not run \(run it\)/);
  assert.match(calibrationLine("Close calls", ok, "other", "v", "run it"), /STALE \(calibrated m, judging with other/);
  assert.match(calibrationLine("Close calls", ok, "m", "w", "run it"), /STALE \(the judge's instructions changed/);
  assert.equal(calibrationLine("Close calls", ok, "m", "v", "run it"), "Close calls: 14/15 in every round (14, 15) (passed, m, same grade twice for 13/15)");
  // An old one-round file (no rounds recorded) reads as before.
  assert.equal(calibrationLine("Judge calibration", { model: "m", judgeVersion: "v", correct: 10, total: 10, passed: true }, "m", "v", "x"), "Judge calibration: 10/10 (passed, m)");
});

// --- The second judge: seeded sample and agreement beyond chance --------------------------------

test("the second judge's readers are a seeded random sample, not the first few", () => {
  const a = sampleReaders(readers, SECOND_JUDGE_READERS);
  assert.equal(a.size, 14);
  // The same readers whatever order they arrive in, so rescoring reuses remembered answers.
  assert.deepEqual([...sampleReaders([...readers].reverse(), 14)].sort(), [...a].sort());
  // Not simply the first 14 (the old behaviour took the first 5).
  assert.notDeepEqual([...a].sort(), [...readers].sort().slice(0, 14));
  // Another seed draws other readers; asking for more than exist gives them all; 0 gives none.
  assert.notDeepEqual([...sampleReaders(readers, 14, 1)].sort(), [...a].sort());
  assert.equal(sampleReaders(readers.slice(0, 5), 14).size, 5);
  assert.equal(sampleReaders(readers, 0).size, 0);
});

test("Cohen's kappa matches a worked example and is 1 for identical grades", () => {
  // 50 picks: 20 both good+, 5 main only, 10 second only, 15 both weak. Observed 0.7, chance 0.5, kappa 0.4.
  const pairs: Pair[] = [
    ...Array.from({ length: 20 }, (): Pair => [true, true]),
    ...Array.from({ length: 5 }, (): Pair => [true, false]),
    ...Array.from({ length: 10 }, (): Pair => [false, true]),
    ...Array.from({ length: 15 }, (): Pair => [false, false]),
  ];
  assert.ok(Math.abs(cohensKappa(pairs)! - 0.4) < 1e-9);
  assert.equal(cohensKappa(pairs.map(([a]): Pair => [a, a])), 1);
  assert.equal(cohensKappa([]), null);
  // Every pick good+ for both: agreement is total but kappa can't be computed.
  assert.equal(cohensKappa([[true, true], [true, true]]), null);
});

const readerPairs = (n: number, f: (r: number, p: number) => Pair): Pair[][] => Array.from({ length: n }, (_, r) => [0, 1, 2].map((p) => f(r, p)));

test("a second judge that always says good+ shows no agreement beyond chance (planted mistake)", () => {
  // The main judge calls about 1 in 4 picks weak; the second calls everything good+. Raw agreement
  // looks high (about 75%), but kappa is 0 and the check misses.
  const a = agreementOf(readerPairs(14, (r, p) => [(r + p) % 4 !== 0, true]));
  assert.ok(a.agreed / a.compared > 0.7);
  assert.equal(a.kappa, 0);
  assert.equal(a.passed, false);
  assert.equal(a.weakAgreed, 0);
  assert.match(agreementLine(a, "second"), /MISS \(mark 0.6\)/);
});

test("a second judge that guesses at random lands near zero; one that agrees closely passes", () => {
  const rand = seeded(7);
  const guessing = agreementOf(readerPairs(14, (r, p) => [(r + p) % 3 !== 0, rand() < 0.67]));
  assert.ok(Math.abs(guessing.kappa!) < 0.35, `kappa ${guessing.kappa}`);
  assert.equal(guessing.passed, false);
  // Agrees on everything except two picks.
  const close = agreementOf(readerPairs(14, (r, p) => {
    const main = (r + p) % 3 !== 0;
    return [main, r === 2 && p === 0 ? !main : r === 9 && p === 1 ? !main : main];
  }));
  assert.ok(close.kappa! >= KAPPA_BAR, `kappa ${close.kappa}`);
  assert.equal(close.passed, true);
  // The range brackets the point estimate and is repeatable.
  assert.ok(close.low! <= close.kappa! && close.kappa! <= close.high!);
  assert.deepEqual(agreementOf(readerPairs(14, (r, p) => [(r + p) % 3 !== 0, (r * p) % 4 !== 1])), agreementOf(readerPairs(14, (r, p) => [(r + p) % 3 !== 0, (r * p) % 4 !== 1])));
  assert.match(agreementLine(close, "second"), /^Second judge \(second, 14 readers\): agreed on 40\/42 picks .*95% range .* · agreed on \d+\/14 picks the main judge called weak · PASS \(mark 0.6/);
  // The reviewer's case: 8 weak picks by the main judge, the second catches 6 and flags 2 good
  // ones. Kappa is about 0.69, a pass, but its range dips below 0.6, and the line says so.
  const borderline = agreementOf(readerPairs(14, (r, p) => {
    const k = r * 3 + p;
    const main = k >= 8; // the first 8 picks are weak
    return [main, k < 6 ? false : k < 8 ? true : k < 10 ? false : true];
  }));
  assert.ok(Math.abs(borderline.kappa! - 0.69) < 0.01, `kappa ${borderline.kappa}`);
  assert.equal(borderline.passed, true);
  assert.ok(borderline.low! < KAPPA_BAR);
  assert.match(agreementLine(borderline, "s"), /PASS \(mark 0.6; the range dips below it, so consistent with substantial agreement, not proof of it\)$/);
});

test("too few readers gives kappa without a range; no second judge says not run", () => {
  const few = agreementOf(readerPairs(5, (r, p) => [(r + p) % 2 === 0, (r + p) % 2 === 0]));
  assert.equal(few.kappa, 1);
  assert.equal(few.low, null);
  assert.match(agreementLine(few, "s"), /too few readers for a range/);
  // Off by default; the line says how to turn it on for a decision run (Grim, Dec 7).
  assert.equal(SECOND_JUDGE_DEFAULT, 0);
  assert.equal(agreementLine(agreementOf([]), "s"), "Second judge: not run (for decision runs, set SECOND_JUDGE=14)");
  const oneBucket = agreementOf(readerPairs(12, (): Pair => [true, true]));
  assert.equal(oneBucket.passed, null);
  assert.match(agreementLine(oneBucket, "s"), /can't compute .* · no weak picks to compare · pass mark not measurable/);
});

// --- Checks the judge didn't answer --------------------------------------------------------------

const pickScore = (extra: Partial<PickScore> = {}): PickScore => ({
  relevanceReason: "r", relevance: "good", hardRules: [], strong: [], weighed: [], nonObviousReason: "n", nonObvious: "good", cardReason: "c", cardAccuracy: "pass", ...extra,
});
const scoredCase = (picks: PickScore[], second?: PickScore[]): ScoredCase => {
  const score = (ps: PickScore[]): CaseScore => ({ model: "judge", picks: ps, rangeReason: "", range: "good", safetyReason: "", safety: "n/a" });
  return {
    id: "c1", label: "c1", doorway: "feeling", checks: { hardRules: [], strong: [], weighed: [], nonObviousRequired: false }, ok: true, serverMs: 1, costUsd: 0,
    picks: picks.map((_, i) => ({ title: `b${i}`, author: "A", card: "", facts: { status: "found", found: true, subjects: [], tags: [], description: "" } })),
    score: score(picks), second: second ? score(second) : undefined,
  };
};

test("a check the judge skipped is marked, still counted as broken or not honoured", () => {
  const out = align(["avoid: horror", "avoid: gore"], [{ item: "avoid: horror", verdict: "pass", reason: "fine" }], "fail");
  assert.equal(out[0].missing, undefined);
  assert.deepEqual(out[1], { item: "avoid: gore", verdict: "fail", reason: "the judge gave no verdict for this check", missing: true });
});

test("the scorecard counts checks the judge didn't answer, leaving length rules out", () => {
  const skipped = { item: "mood: eerie", verdict: "no", reason: "the judge gave no verdict for this check", missing: true as const };
  const answered = { item: "avoid: horror", verdict: "pass", reason: "ok" };
  const length = { item: "short: about 200 to 300 pages", verdict: "unknown", reason: "page count unknown" };
  const c = scoredCase([pickScore({ hardRules: [answered, length], strong: [skipped] }), pickScore({ hardRules: [answered, length], weighed: [answered] }), pickScore()]);
  const row = scorecard([{ name: "r", kind: "engine", set: "t", cases: [c] }]).find((r) => r.name === "Checks the judge didn't answer")!;
  assert.deepEqual(row.values, ["1 of 4 checks"]);
  assert.deepEqual(row.pass, [null]); // tracked: it never decides the verdict on its own
});

test("the scorecard's agreement uses every second-judged reader", () => {
  const c = scoredCase([pickScore(), pickScore({ relevance: "weak" }), pickScore()], [pickScore(), pickScore(), pickScore()]);
  const a = judgeAgreement([{ name: "r", kind: "engine", set: "t", cases: [c] }]);
  assert.equal(a.compared, 3);
  assert.equal(a.agreed, 2);
  assert.equal(a.weakByMain, 1);
  assert.equal(a.weakAgreed, 0);
});
