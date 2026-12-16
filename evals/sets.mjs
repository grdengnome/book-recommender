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

// The answers part, as the profile stores it (what the engine sees).
const asProfileAnswers = (answers) =>
  answers.map((a) => (a.typed === undefined ? { question: a.question, answer: a.answer } : { question: a.question, answer: a.answer, typed: a.typed }));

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
    const at = c?.id ?? "?";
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
    else if (JSON.stringify(c.profile?.answers) !== JSON.stringify(asProfileAnswers(c.answers)))
      problems.push(`${at}: the profile's answers don't match the answers part`);
    if (c.profile?.slots?.audience?.value === "children") problems.push(`${at}: v0 has no children's books (decision 1.14)`);
    if (!Array.isArray(c.checks?.hardRules)) problems.push(`${at}: checks.hardRules (a list, possibly empty)`);
  }
  if (set.frozen === true) {
    const first = set.cases.slice(0, EARLY_STOP);
    for (const d of DOORWAYS) if (!first.some((c) => c.tags?.doorway === d)) problems.push(`run order: no ${d} reader in the first ${EARLY_STOP}`);
    for (const d of DIFFICULTIES) if (!first.some((c) => c.tags?.difficulty === d)) problems.push(`run order: no ${d} reader in the first ${EARLY_STOP}`);
  }
  return problems;
}

/**
 * Whether a run may use a set. Tuning sets: always. Held-out sets: a decision run on a frozen set,
 * or the pilot on an unfrozen one; nothing else (smoke and quick runs use tuning readers).
 * @param {{ split: string, frozen?: boolean, purpose?: string, decision?: string }} r
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function access({ split, frozen, purpose, decision }) {
  if (split === "tuning") return { ok: true };
  if (purpose === "decision") {
    if (!DECISIONS.includes(decision ?? "")) return { ok: false, reason: `a decision run names which one: DECISION=${DECISIONS.join(", ")}` };
    if (frozen !== true) return { ok: false, reason: "decision runs use the frozen set only; this one isn't frozen yet" };
    return { ok: true };
  }
  if (purpose === "pilot") {
    if (frozen !== false) return { ok: false, reason: "the pilot runs once, before the set is frozen; this set is frozen" };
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
    const allowed = access({ split: set.split, frozen: set.frozen, purpose, decision });
    if (!allowed.ok) throw new Error(`${tool} refused held-out set ${name}: ${allowed.reason}`);
    if (logFile) fs.appendFileSync(logFile, JSON.stringify({ at: new Date().toISOString(), set: name, tool, purpose, decision: decision ?? null }) + "\n");
  }
  return { ...set, heldOut: set.split === "held-out" };
}

/**
 * For tools that study individual readers (listing failures, card checks, lookups, calibration,
 * the noise report): they refuse anything from a held-out set.
 * @param {string} setName @param {string} tool @param {string} [dir]
 */
export function assertTuningOnly(setName, tool, dir = CASES_DIR) {
  if (splitOf(setName, dir) !== "tuning") throw new Error(`${tool} works on tuning readers only; ${setName} is held-out (decision 3.28)`);
}

// Near-copies (plan check 4): the same doorway, the same hard rules, and more than half the words
// in their cards and typed answers shared. Readers without a card (the tuning set) use their label.
const words = (c) => {
  const typed = (c.answers ?? c.profile?.answers ?? []).filter((a) => a.typed).map((a) => a.answer);
  const card = c.card ? [c.card.wants, ...c.card.wontRead] : [c.label ?? ""];
  return new Set([...card, ...typed].join(" ").toLowerCase().match(/[\p{L}\p{N}']{3,}/gu) ?? []);
};
const doorwayOf = (c) => c.tags?.doorway ?? c.profile?.doorway;
const rulesOf = (c) => JSON.stringify([...(c.checks?.hardRules ?? [])].map((r) => String(r).toLowerCase().trim()).sort());
export const NEAR_COPY_SHARE = 0.5;

/** @param {any} a @param {any} b */
export function nearCopy(a, b) {
  if (doorwayOf(a) !== doorwayOf(b) || rulesOf(a) !== rulesOf(b)) return false;
  const wa = words(a);
  const wb = words(b);
  const shared = [...wa].filter((w) => wb.has(w)).length;
  const all = new Set([...wa, ...wb]).size;
  return all > 0 && shared / all > NEAR_COPY_SHARE;
}
