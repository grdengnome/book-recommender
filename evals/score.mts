// Scores eval runs against the readiness bar (docs/quality/readiness-bar.md, decision 3.8).
// Reads the results files evals/run.mjs wrote, looks up every pick's catalog facts, has the judge
// score each reader's picks, optionally runs the plain-Claude baseline and a second judge, then
// prints the scorecard and writes a scored JSON file and a review page to evals/results/.
// Costs money (the judge is Opus) only for questions it hasn't answered before: a first scoring of
// 21 readers is about $1 plus about $1 for plain Claude; rescoring unchanged picks is free.
//
//   node --env-file=.env.local --import ./tests/support/resolve.mts evals/score.mts
// Settings:
//   RUNS=profile-v1-run1.json,profile-v1-run2.json   results files in evals/results/ (required)
//   BASELINE=1        also run and score plain Claude on the same readers
//   SECOND_JUDGE=14   cross-check this many readers with the second judge, drawn at random from a
//                     fixed seed (default 0 = off; 14, about 40 picks, at decision runs: stage 8,
//                     Gate 3, a judge change, each checkpoint; decision 3.21). About $0.05 a reader
//   REFRESH_FACTS=1   look every book up in the catalogs again instead of reusing saved facts
//   NO_CACHE=1        ask the judge afresh instead of reusing remembered answers (to measure its
//                     randomness); by default an identical question is answered from evals/results/cache/
//   OUT=baseline-nov  name for the scored file and review page (default: first run's name)
//   MAX_USD=5         spend cap for this scoring's new paid calls (default 5; none = off). Past it,
//                     scoring stops and saves; remembered answers are free and don't count
//
// One failed judge call never loses a paid run: that reader is recorded as unscored with the
// error, and the scored file is saved as each run finishes. Out of API credit, it stops at once;
// answers so far are remembered, so the rerun only pays for the rest.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderBrief } from "@/lib/engine/profile/renderBrief";
import { modelFor } from "@/lib/ai/gateway";
import type { TasteProfile } from "@/lib/contracts/tasteProfile";
import { CATALOG_VERSION, lookupFacts, type CatalogFacts } from "./judge/catalog";
import { remember } from "./judge/cache";
import { JUDGE_VERSION, judgeCase, type CaseChecks } from "./judge/judge";
import { plainClaudePicks } from "./judge/baseline";
import { checkCards } from "./judge/cardCheck";
import { judgeAgreement, scorecard, type ScoredCase, type ScoredRun } from "./judge/scorecard";
import { agreementLine, sampleReaders, SECOND_JUDGE_DEFAULT } from "./judge/agreement";
import { calibrationLine, resultFile, type CalibrationResult } from "./judge/calibration";
import { reviewPage } from "./judge/review";
import { StopScoringError } from "./judge/errors";
import { scoringLimit, spendSummary } from "./judge/spend";
import { pool } from "./judge/pool";
import { comparisonSummaries } from "./judge/compare";
import { EARLY_STOP, loadSet, logHeldOutEnd } from "./sets.mjs";
import { sliceLines } from "./judge/slices";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RESULTS = path.join(HERE, "results");

interface CaseDef {
  id: string;
  label: string;
  profile?: TasteProfile;
  tasteDescription?: string;
  checks?: CaseChecks;
}
interface EnginePick { title: string; author: string; hook?: string; why?: string; angleHeading?: string; angleText?: string; mood?: string; headsUp?: string | null; coverUrl?: string | null; pages?: number | null }
interface RunResult { id: string; picks?: EnginePick[]; error?: unknown; driverMs?: number; trace?: { totalMs?: number; totalUsd?: number | null } | null }

// A bad MAX_USD stops here, before anything is paid for.
scoringLimit();

const NO_CHECKS: CaseChecks = { hardRules: [], strong: [], weighed: [], nonObviousRequired: false };
const errText = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 300);

// Catalog facts are saved and reused (evals/results/cache/facts.json) while the lookup rules are
// unchanged: rescoring sees exactly the same evidence (reader counts drift daily, which would
// otherwise change every judge question) and skips the slow lookups. Failed lookups, or ones
// missing Hardcover's evidence, aren't kept. REFRESH_FACTS=1 looks every book up again.
const factsMemo = new Map<string, Promise<CatalogFacts>>();
function facts(title: string, author: string): Promise<CatalogFacts> {
  const key = `${title}|${author}`.toLowerCase();
  let f = factsMemo.get(key);
  if (!f) {
    f = remember("facts", { v: CATALOG_VERSION, title, author }, () => lookupFacts(title, author), {
      fresh: process.env.REFRESH_FACTS === "1",
      keep: (x) => x.status !== "error" && !x.hardcoverError && !x.descriptionError,
    }).then((r) => {
      // A failed lookup is retried for the next pick that needs it, not reused within the run.
      if (r.value.status === "error" || r.value.hardcoverError || r.value.descriptionError) factsMemo.delete(key);
      return r.value;
    });
    factsMemo.set(key, f);
  }
  return f;
}

// A few readers at a time: fast, without hammering the catalogs or the API.
const runFiles = (process.env.RUNS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
if (!runFiles.length) throw new Error("Set RUNS to one or more results files in evals/results/, e.g. RUNS=profile-v1-run1.json");
// The second judge only means something as a different model: the same model would agree with
// itself (and answer from the same remembered verdicts), so it's skipped then.
const sameJudge = modelFor("evalSecondJudge") === modelFor("evalJudge");
if (sameJudge) console.warn("Second judge skipped: it's set to the same model as the judge");
const secondN = sameJudge ? 0 : Number(process.env.SECOND_JUDGE ?? SECOND_JUDGE_DEFAULT);
if (!Number.isInteger(secondN) || secondN < 0) throw new Error(`SECOND_JUDGE must be a whole number of readers, 0 or more (got "${process.env.SECOND_JUDGE}")`);
const out = process.env.OUT || runFiles[0].split("+")[0].replace(/\.json$/, "");

// A run can combine files with "+": later files replace earlier ones reader by reader, e.g.
// profile-v1-run1.json+profile-v1-pages1.json is the baseline with the length readers' page-count
// run (decision 3.13). CASE_IDS scores only those readers in every run, so runs of different
// sizes are compared on the same readers.
const onlyIds = (process.env.CASE_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const loadRun = (spec: string) => {
  const parts = spec.split("+").map((f) => JSON.parse(readFileSync(path.join(RESULTS, f), "utf8")) as { set: string; results: RunResult[] });
  if (parts.some((p) => p.set !== parts[0].set)) throw new Error(`${spec}: all combined files must be from the same case set`);
  const merged = new Map<string, RunResult>();
  for (const p of parts) for (const r of p.results) merged.set(r.id, r);
  let results = [...merged.values()];
  if (onlyIds.length) results = results.filter((r) => onlyIds.includes(r.id));
  return { set: parts[0].set, results };
};
const runsRaw = runFiles.map(loadRun);
if (onlyIds.length) runsRaw.forEach((r, i) => { const missing = onlyIds.filter((id) => !r.results.some((x) => x.id === id)); if (missing.length) console.warn(`${runFiles[i]}: no result for ${missing.join(", ")}`); });
const setName = runsRaw[0].set;
if (runsRaw.some((r) => r.set !== setName)) throw new Error("All RUNS must be from the same case set");
// The front door (decision 3.28): held-out readers load only for a decision run on a frozen set.
const loaded = loadSet(setName, { tool: "score.mts" });
const cases = loaded.cases as CaseDef[];
const HELD_OUT = loaded.heldOut;
if (HELD_OUT) {
  // A held-out scoring covers the first 30 readers (stage 8's early stop) or all of them, never a
  // hand-picked few, so a "total" can't be one reader's result; and its files keep the heldout-
  // name the permission block covers.
  if (onlyIds.length) throw new Error("CASE_IDS can't be used with a held-out set: it would turn the totals into a few readers' results");
  const scoredIds = (rs: RunResult[]) => JSON.stringify(rs.map((r) => r.id).sort());
  const allowed = [cases.slice(0, EARLY_STOP), cases].map((cs) => JSON.stringify(cs.map((c) => c.id).sort()));
  for (const r of runsRaw) if (!allowed.includes(scoredIds(r.results))) throw new Error(`A held-out scoring covers the first ${EARLY_STOP} readers or all of them; these results cover ${r.results.length}`);
  if (!out.startsWith("heldout-")) throw new Error("A held-out scoring's OUT name must start with heldout-, so its files stay covered by the permission block");
}
const byId = new Map(cases.map((c) => [c.id, c]));
const briefOf = (c: CaseDef) => (c.profile ? renderBrief(c.profile) : c.tasteDescription ?? "");
const briefs = Object.fromEntries(cases.map((c) => [c.id, briefOf(c)]));

async function scoreEngineRun(name: string, results: RunResult[]): Promise<ScoredRun> {
  const known = results.filter((r) => {
    if (byId.has(r.id)) return true;
    console.warn(`[${name}] skipping ${HELD_OUT ? "a reader" : r.id}: not in case set ${setName} (an older results file?)`);
    return false;
  });
  // The second judge's readers: a seeded random sample of the readers with picks (sweep S11), the
  // same every scoring, so remembered answers are reused.
  const secondIds = sampleReaders(known.filter((r) => r.picks?.length).map((r) => r.id), secondN);
  const scored = await pool(known, 3, async (r): Promise<ScoredCase> => {
    const def = byId.get(r.id)!;
    const checks = def.checks ?? NO_CHECKS;
    const enginePicks = r.picks ?? [];
    const picks = await Promise.all(enginePicks.map(async (p) => ({
      title: p.title,
      author: p.author,
      card: [p.hook, p.why, p.angleText].filter(Boolean).join(" "),
      coverUrl: p.coverUrl ?? null,
      pages: p.pages ?? null,
      facts: await facts(p.title, p.author),
    })));
    const traced = typeof r.trace?.totalMs === "number";
    const base: ScoredCase = {
      id: r.id, label: def.label, doorway: def.profile?.doorway ?? "", checks, ok: enginePicks.length === 3,
      error: r.error ? JSON.stringify(r.error).slice(0, 200) : undefined,
      serverMs: traced ? r.trace!.totalMs! : r.driverMs ?? null, timeFrom: traced ? "trace" : "driver",
      costUsd: r.trace?.totalUsd ?? null, picks, score: null,
    };
    if (!picks.length) return base;
    // The review page shows the full card; the judge sees only the one-line "why", the same amount
    // of text plain Claude gives, so the comparison is about the books chosen, not the writing.
    const judgePicks = picks.map((p, k) => ({ ...p, card: enginePicks[k].why ?? "" }));
    try {
      base.score = await judgeCase({ brief: briefOf(def), checks, picks: judgePicks });
      if (secondIds.has(r.id)) base.second = await judgeCase({ brief: briefOf(def), checks, picks: judgePicks, job: "evalSecondJudge" });
      // The card check reads each whole card (hook, why, angle, mood word), engine picks only.
      if (enginePicks.every((p) => p.hook && p.why)) {
        base.cardCheck = await checkCards(briefOf(def), picks.map((p, k) => ({
          ...p,
          fields: { hook: enginePicks[k].hook ?? "", why: enginePicks[k].why ?? "", angleHeading: enginePicks[k].angleHeading ?? "", angleText: enginePicks[k].angleText ?? "", mood: enginePicks[k].mood ?? "", headsUp: enginePicks[k].headsUp ?? null },
        })));
      }
      if (!HELD_OUT) console.log(`[${name}] ${r.id} scored${base.score.reused ? " (remembered)" : ""}`);
    } catch (err) {
      if (err instanceof StopScoringError) throw err;
      base.judgeError = errText(err);
      console.error(`[${name}] ${HELD_OUT ? "a held-out reader" : r.id} NOT scored: ${base.judgeError}`);
    }
    return base;
  });
  return { name, kind: "engine", set: setName, cases: scored };
}

async function scoreBaseline(ids: Set<string>): Promise<ScoredRun> {
  const scored = await pool(cases.filter((c) => ids.has(c.id)), 3, async (def): Promise<ScoredCase> => {
    const checks = def.checks ?? NO_CHECKS;
    const base: ScoredCase = { id: def.id, label: def.label, doorway: def.profile?.doorway ?? "", checks, ok: false, picks: [], score: null };
    try {
      const { picks: raw, ms, reused } = await plainClaudePicks(briefOf(def));
      base.picksReused = reused;
      base.picks = await Promise.all(raw.map(async (p) => ({ title: p.title, author: p.author, card: p.why, facts: await facts(p.title, p.author) })));
      base.ok = base.picks.length === 3;
      base.serverMs = ms;
      base.score = await judgeCase({ brief: briefOf(def), checks, picks: base.picks });
      if (!HELD_OUT) console.log(`[plain Claude] ${def.id} scored${base.score.reused ? " (remembered)" : ""}`);
    } catch (err) {
      if (err instanceof StopScoringError) throw err;
      base.judgeError = errText(err);
      console.error(`[plain Claude] ${HELD_OUT ? "a held-out reader" : def.id} NOT scored: ${base.judgeError}`);
    }
    return base;
  });
  return { name: "plain Claude", kind: "baseline", set: setName, cases: scored };
}

const judgeModel = modelFor("evalJudge");
const readCal = (set: string): CalibrationResult | null => {
  const p = path.join(RESULTS, resultFile(set));
  return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as CalibrationResult) : null;
};
const calibration = [
  calibrationLine("Judge calibration", readCal("judge-calibration"), judgeModel, JUDGE_VERSION, "run evals/calibrate.mts"),
  calibrationLine("Close calls", readCal("judge-close-calls"), judgeModel, JUDGE_VERSION, "run evals/calibrate.mts with CAL_SET=judge-close-calls REPEAT=2"),
].join(" · ");

const engineRuns: ScoredRun[] = [];
let baseline: ScoredRun | undefined;
function save() {
  const rows = scorecard(engineRuns, baseline, { heldOut: HELD_OUT });
  const agreement = agreementLine(judgeAgreement(engineRuns), modelFor("evalSecondJudge"));
  writeFileSync(path.join(RESULTS, `${out}-scored.json`), JSON.stringify({ engineRuns, baseline, rows, calibration, agreement }, null, 2));
  writeFileSync(path.join(RESULTS, `${out}-review.html`), reviewPage({ title: `Readiness: ${setName}`, rows, engineRuns, baseline, briefs, calibration, agreement, summaries: comparisonSummaries(engineRuns, baseline) }));
  return { rows, agreement };
}

try {
  for (const [i, raw] of runsRaw.entries()) {
    engineRuns.push(await scoreEngineRun(runFiles[i].replace(/\.json/g, ""), raw.results));
    save();
  }
  if (process.env.BASELINE === "1") {
    // Plain Claude answers exactly the readers the engine runs covered.
    baseline = await scoreBaseline(new Set(engineRuns.flatMap((r) => r.cases.map((c) => c.id))));
  }
} catch (err) {
  if (!(err instanceof StopScoringError)) throw err;
  // Every answer already paid for is remembered, so the rerun after a top-up only pays for the rest.
  console.error(`\nStopped: ${err.message}`);
  console.error(`Spend: ${spendSummary()}`);
  process.exit(1);
}
const { rows, agreement } = save();

// Scorecard summary: no reader data, safe to paste into a PR or chat.
// The plain-words comparisons come first, so the result reads without the table (D2).
for (const summary of comparisonSummaries(engineRuns, baseline, { perReader: !HELD_OUT })) console.log(`\n${summary.join("\n")}`);
console.log(`\nScorecard (${setName}; ${engineRuns.map((r) => r.name).join(", ")})`);
console.log(calibration);
console.log(agreement);
for (const r of rows) {
  const marks = r.pass.map((p) => (p === null ? "–" : p ? "PASS" : "MISS")).join(" / ");
  console.log(`${r.group.padEnd(8)} ${r.name.padEnd(34)} ${marks.padEnd(12)} ${r.values.join(" | ")}`);
}
// Held-out runs also show slices by tag (5+ readers each); the verdict comes from the totals alone.
if (HELD_OUT) for (const run of engineRuns) console.log(`\n${sliceLines(run, cases).join("\n")}`);
console.log(`Spend: ${spendSummary()}`);
if (HELD_OUT) logHeldOutEnd(setName, "score.mts", spendSummary());
console.log(`\nWrote evals/results/${out}-scored.json and ${out}-review.html`);
