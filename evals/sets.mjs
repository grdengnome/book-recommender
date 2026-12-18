// The one front door to the reader sets in evals/cases/ (decision 3.28; plan in
// docs/quality/test-readers-v2-plan.md). Every eval script reads a set through loadSet or checks a
// results file with assertTuningOnly; tests/eval-split.test.mts fails if a script opens
// evals/cases/ any other way.
//
// Every set is marked tuning or held-out in evals/splits.json (a registry, so frozen sets are never
// edited to add the mark; a held-out set's own file says so too). Tuning readers are the ones we study and tune against.
// Held-out readers only grade: they load for a decision run (PURPOSE=decision with DECISION=stage8,
// gate or checkpoint) once the set is frozen, or for the one pilot (PURPOSE=pilot) before it is.
// Every held-out load is logged in evals/heldout-log.jsonl. Held-out readers must have all three
// parts: a card (who they are), their answers tied to questions and slots, and the profile the
// engine reads (built from those answers).
//
// Plain JavaScript so evals/run.mjs can use it too; types are in the JSDoc.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CASES_DIR = path.join(HERE, "cases");
export const HELD_OUT_LOG = path.join(HERE, "heldout-log.jsonl");
export const SPLITS_FILE = path.join(HERE, "splits.json");
export const SPLITS = ["tuning", "held-out"];
export const DECISIONS = ["stage8", "gate", "checkpoint"];
export const DOORWAYS = ["loved", "feeling", "ingredient", "moment", "surprise"];
export const DIFFICULTIES = ["ordinary", "hard"];
// A frozen held-out set stops early after this many readers at most (stage 8's cost lever), so the
// first this-many readers must cover every doorway and both difficulties.
export const EARLY_STOP = 30;
// The tools that may load an unfrozen held-out set for the one pilot: the runner and the pilot check.
export const PILOT_TOOLS = ["run.mjs", "pilot.mjs"];

const isText = (v) => typeof v === "string" && v.trim().length > 0;
const isRec = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/** The registry: set name → "tuning" or "held-out". @param {string} [file] @returns {Record<string, string>} */
export function splits(file = SPLITS_FILE) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/** @param {string} name @param {string} [dir] */
function readSetFile(name, dir = CASES_DIR) {
  // Set names are plain words, so a name can never point outside the cases folder.
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Set names are lowercase letters, digits and dashes (got "${name}")`);
  const file = path.join(dir, `${name}.json`);
  if (!fs.existsSync(file)) {
    const sets = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
    throw new Error(`No case set "${name}". Available: ${sets.join(", ")}`);
  }
  const set = JSON.parse(fs.readFileSync(file, "utf8"));
  const split = splits(path.join(dir, "..", "splits.json"))[name];
  if (!SPLITS.includes(split)) throw new Error(`Set ${name} isn't in evals/splits.json as "tuning" or "held-out"`);
  // Held-out set names start with "heldout-", so Claude's project permissions can block them by name
  // (.claude/settings.json); a tuning set never does.
  if ((split === "held-out") !== name.startsWith("heldout-")) throw new Error(`Set ${name}: held-out set names, and only those, start with "heldout-"`);
  // A held-out set says so in its own file too, so a copy can't lose the mark.
  if ((set.split === "held-out") !== (split === "held-out")) throw new Error(`Set ${name}: its file and evals/splits.json disagree on held-out`);
  return { ...set, split };
}

/** Whether a set is "tuning" or "held-out". @param {string} name @param {string} [dir] */
export function splitOf(name, dir = CASES_DIR) {
  return readSetFile(name, dir).split;
}

// The profile's answers must be the answers part, question for question (what the engine sees).
const sameAnswers = (profileAnswers, answers) =>
  Array.isArray(profileAnswers) &&
  profileAnswers.length === answers.length &&
  answers.every((a, i) => profileAnswers[i]?.question === a.question && profileAnswers[i]?.answer === a.answer && profileAnswers[i]?.typed === a.typed);

/**
 * What's missing or wrong in a held-out set: all three parts on every reader, tags that match the
 * profile, no children's audience (decision 1.14), and, once frozen, a balanced run order.
 * @param {any} set @returns {string[]}
 */
export function heldOutProblems(set) {
  const problems = [];
  if (!isText(set.flowVersion)) problems.push("flowVersion: the question-flow version the answers were written for");
  if (typeof set.frozen !== "boolean") problems.push("frozen: true or false");
  if (!Array.isArray(set.cases) || !set.cases.length) return [...problems, "cases: none"];
  for (const c of set.cases) {
    if (!isRec(c)) {
      problems.push("cases: every reader must be an object");
      continue;
    }
    const at = c.id ?? "?";
    if (!isRec(c.card) || !isText(c.card.wants) || !Array.isArray(c.card.wontRead) || !c.card.wontRead.every((w) => typeof w === "string"))
      problems.push(`${at}: card needs wants (text) and wontRead (a list, possibly empty)`);
    if (!isRec(c.tags) || !DOORWAYS.includes(c.tags.doorway) || !DIFFICULTIES.includes(c.tags.difficulty))
      problems.push(`${at}: tags need a doorway and a difficulty (ordinary or hard)`);
    else if (c.profile?.doorway !== c.tags.doorway) problems.push(`${at}: the doorway tag doesn't match the profile`);
    const answersOk =
      Array.isArray(c.answers) &&
      c.answers.length > 0 &&
      c.answers.every((a) => isRec(a) && isText(a.questionId) && isText(a.question) && isText(a.slot) && isText(a.answer) && (a.typed === undefined || typeof a.typed === "boolean"));
    if (!answersOk) problems.push(`${at}: answers need questionId, question, slot and answer on each`);
    else if (!sameAnswers(c.profile?.answers, c.answers))
      problems.push(`${at}: the profile's answers don't match the answers part`);
    if (c.profile?.slots?.audience?.value === "children") problems.push(`${at}: v0 has no children's books (decision 1.14)`);
    if (!Array.isArray(c.checks?.hardRules)) problems.push(`${at}: checks.hardRules (a list, possibly empty)`);
  }
  if (set.frozen === true) {
    // The first 30 hold at least half (rounded down; rounding up for every group at once would need
    // more than 30 places) of each doorway's and each
    // difficulty's readers, so an early stop keeps roughly the full set's mix.
    const first = set.cases.slice(0, EARLY_STOP);
    const check = (key, values) => {
      for (const v of values) {
        const all = set.cases.filter((c) => c?.tags?.[key] === v).length;
        // A frozen set has every doorway and both difficulties.
        if (all === 0) {
          problems.push(`run order: no ${v} readers at all`);
          continue;
        }
        const need = Math.max(1, Math.floor(all / 2));
        const got = first.filter((c) => c?.tags?.[key] === v).length;
        if (got < need) problems.push(`run order: ${got} ${v} reader(s) in the first ${EARLY_STOP}, need at least ${need}`);
      }
    };
    check("doorway", DOORWAYS);
    check("difficulty", DIFFICULTIES);
  }
  return problems;
}

/**
 * Whether a run may use a set. Tuning sets: always. Held-out sets: a decision run on a frozen set,
 * or the pilot on an unfrozen one; nothing else (smoke and quick runs use tuning readers).
 * The pilot is for the runner only (no scoring: no grades), and once per set unless it's resuming.
 * @param {{ split: string, frozen?: boolean, purpose?: string, decision?: string, tool?: string, pilotsSoFar?: number, resume?: boolean }} r
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function access({ split, frozen, purpose, decision, tool, pilotsSoFar = 0, resume = false }) {
  if (split === "tuning") return { ok: true };
  if (purpose === "decision") {
    if (!DECISIONS.includes(decision ?? "")) return { ok: false, reason: `a decision run names which one: DECISION=${DECISIONS.join(", ")}` };
    if (frozen !== true) return { ok: false, reason: "decision runs use the frozen set only; this one isn't frozen yet" };
    return { ok: true };
  }
  if (purpose === "pilot") {
    if (frozen !== false) return { ok: false, reason: "the pilot runs once, before the set is frozen; this set is frozen" };
    if (!PILOT_TOOLS.includes(tool ?? "")) return { ok: false, reason: `the pilot checks mechanics only, so only ${PILOT_TOOLS.join(" or ")} may load it (no scoring, no grades)` };
    if (pilotsSoFar > 0 && !resume) return { ok: false, reason: "the pilot has already run for this set (see evals/heldout-log.jsonl); RESUME=1 only to finish that same run" };
    return { ok: true };
  }
  return { ok: false, reason: "held-out readers only load for a decision run (PURPOSE=decision DECISION=stage8|gate|checkpoint) or the pilot (PURPOSE=pilot). Smoke and quick runs use tuning readers" };
}

/**
 * Loads a reader set for a script. Held-out sets are checked in full and logged.
 * @param {string} name
 * @param {{ tool: string, env?: Record<string, string | undefined>, dir?: string, logFile?: string | null }} opts
 */
export function loadSet(name, { tool, env = process.env, dir = CASES_DIR, logFile = HELD_OUT_LOG }) {
  const set = readSetFile(name, dir);
  if (set.split === "held-out") {
    const problems = heldOutProblems(set);
    if (problems.length) throw new Error(`Held-out set ${name} isn't complete:\n- ${problems.join("\n- ")}`);
    const purpose = env.PURPOSE;
    const decision = env.DECISION;
    // Each pilot tool loads the set once: the runner, then the pilot check on the runner's results.
    const pilotsSoFar = purpose === "pilot" && logFile ? readLog(logFile).filter((e) => e.set === name && e.purpose === "pilot" && e.tool === tool && !e.end).length : 0;
    const allowed = access({ split: set.split, frozen: set.frozen, purpose, decision, tool, pilotsSoFar, resume: env.RESUME === "1" });
    if (!allowed.ok) throw new Error(`${tool} refused held-out set ${name}: ${allowed.reason}`);
    if (logFile) fs.appendFileSync(logFile, JSON.stringify({ at: new Date().toISOString(), set: name, tool, purpose, decision: decision ?? null }) + "\n");
  }
  return { ...set, heldOut: set.split === "held-out" };
}

/** @param {string} file @returns {any[]} */
export function readLog(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

/**
 * Closes a held-out run's log entry with what it cost (plan: date, purpose, cost), plus any totals
 * the tool reports (the pilot check's pass and outcome counts).
 * @param {string} set @param {string} tool @param {string} spend @param {string | null} [logFile] @param {Record<string, unknown>} [extra]
 */
export function logHeldOutEnd(set, tool, spend, logFile = HELD_OUT_LOG, extra = {}) {
  if (logFile) fs.appendFileSync(logFile, JSON.stringify({ at: new Date().toISOString(), set, tool, end: true, spend, ...extra }) + "\n");
}

/**
 * For tools that study individual readers (listing failures, card checks, lookups, calibration,
 * the noise report): they refuse anything from a held-out set.
 * @param {string} setName @param {string} tool @param {string} [dir]
 */
export function assertTuningOnly(setName, tool, dir = CASES_DIR) {
  if (splitOf(setName, dir) !== "tuning") throw new Error(`${tool} works on tuning readers only; ${setName} is held-out (decision 3.28)`);
}

// Near-copies (plan check 4): the same doorway, the same kinds of hard rule, and more than half of
// either reader's words (cards and typed answers, common words left out) shared. Readers without a
// card (the tuning set) use their label.
const COMMON = new Set(["the", "and", "but", "for", "with", "something", "anything", "nothing", "that", "this", "not", "about", "just", "really", "want", "like", "book", "books", "read", "into", "from", "some", "more", "very"]);
const words = (c) => {
  const typed = (c.answers ?? c.profile?.answers ?? []).filter((a) => a.typed).map((a) => a.answer);
  const card = c.card ? [c.card.wants, ...c.card.wontRead] : [c.label ?? ""];
  return new Set(([...card, ...typed].join(" ").toLowerCase().match(/[\p{L}\p{N}']{3,}/gu) ?? []).filter((w) => !COMMON.has(w)));
};
const doorwayOf = (c) => c.tags?.doorway ?? c.profile?.doorway;
// The kind of each hard rule (avoid, length, category, audience), so a reworded rule still matches:
// "short: about 200 to 300 pages" and "quick: up to 200 pages" are both length rules.
export const ruleKind = (r) => {
  const s = String(r).toLowerCase().trim();
  if (s.startsWith("avoid:")) return "avoid";
  if (/^(fiction|nonfiction) only$/.test(s)) return "category";
  if (s.startsWith("written for ")) return "audience";
  if (/^(quick|short|medium|long|length):/.test(s)) return "length";
  return s.split(":")[0].trim();
};
const rulesOf = (c) => JSON.stringify([...new Set((c.checks?.hardRules ?? []).map(ruleKind))].sort());
export const NEAR_COPY_SHARE = 0.5;

/** @param {any} a @param {any} b */
export function nearCopy(a, b) {
  if (doorwayOf(a) !== doorwayOf(b) || rulesOf(a) !== rulesOf(b)) return false;
  const wa = words(a);
  const wb = words(b);
  const shared = [...wa].filter((w) => wb.has(w)).length;
  const smaller = Math.min(wa.size, wb.size);
  return smaller > 0 && shared / smaller > NEAR_COPY_SHARE;
}

/**
 * The only writer of a held-out set (promote.mjs, after every drafting check passes): writes
 * cases/<name>.json and marks it held-out in the registry. Refuses a name that isn't heldout-, a
 * set that isn't complete, and ever overwriting a frozen set (14.5).
 * @param {string} name @param {any} set @param {{ dir?: string }} [opts]
 */
export function writeHeldOutSet(name, set, { dir = CASES_DIR } = {}) {
  if (!/^heldout-[a-z0-9-]+$/.test(name)) throw new Error(`Held-out set names start with heldout- (got "${name}")`);
  if (set.set !== name || set.split !== "held-out") throw new Error(`Set ${name}: its file must say set "${name}" and split "held-out"`);
  const problems = heldOutProblems(set);
  if (problems.length) throw new Error(`Held-out set ${name} isn't complete:\n- ${problems.join("\n- ")}`);
  const registryFile = path.join(dir, "..", "splits.json");
  const registry = splits(registryFile);
  if (registry[name] && registry[name] !== "held-out") throw new Error(`${name} is in evals/splits.json as ${registry[name]}`);
  // One open file for the frozen check and the write, so the file can't change between them.
  const fd = fs.openSync(path.join(dir, `${name}.json`), fs.constants.O_RDWR | fs.constants.O_CREAT);
  try {
    const existing = fs.readFileSync(fd, "utf8");
    if (existing.trim() && JSON.parse(existing).frozen === true) throw new Error(`Set ${name} is frozen; never edit a frozen set. Promote a new version instead`);
    fs.ftruncateSync(fd, 0);
    fs.writeSync(fd, JSON.stringify(set, null, 2) + "\n", 0);
  } finally {
    fs.closeSync(fd);
  }
  if (!registry[name]) fs.writeFileSync(registryFile, JSON.stringify({ ...registry, [name]: "held-out" }, null, 2) + "\n");
}

/**
 * Whether a held-out run may resume (decision 3.28). RESUME only finishes the run it started: the
 * results file must exist and hold the same list of readers, so a resume can never become a second
 * pilot under a new OUT name, or run readers the pilot wasn't started on.
 * @param {{ heldOut: boolean, resume: boolean, outExists: boolean, previousCaseIds?: string[] | null, caseIds: string[], outName: string }} r
 * @returns {string | null} why it's refused, or null
 */
export function heldOutResumeProblem({ heldOut, resume, outExists, previousCaseIds, caseIds, outName }) {
  if (!heldOut || !resume) return null;
  if (!outExists) return `RESUME finishes an existing held-out run, but ${outName} doesn't exist; a held-out set isn't run again under a new name (decision 3.28)`;
  if (JSON.stringify(previousCaseIds ?? null) !== JSON.stringify(caseIds))
    return `${outName} was started on a different list of readers (or before this guard existed); a held-out run resumes only the same readers (decision 3.28)`;
  return null;
}
