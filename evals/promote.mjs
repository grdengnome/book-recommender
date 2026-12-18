// The promote step: the only thing that writes a held-out set (decision 3.28; plan in
// docs/quality/test-readers-v2-plan.md). It reruns every drafting check on evals/drafts/<SET>/ and
// writes evals/cases/<SET>.json only if all of them pass. It prints counts, never a reader.
//
//   SET=heldout-v1 BATCH=pilot node --import ./tests/support/resolve.mts evals/promote.mjs
//     the pilot 10, unfrozen, ready for the one pilot run
//   SET=heldout-v1 BATCH=all FREEZE=1 REVIEWED=1 node --import ./tests/support/resolve.mts evals/promote.mjs
//     all 60, frozen: only after the pilot (pilot.mjs logged its end) and Grim's review of the grid
//     and a sample of 5 readers (plan check 8; REVIEWED=1 says he has)
import fs from "node:fs";
import { DOORWAYS, readLog, HELD_OUT_LOG, writeHeldOutSet } from "./sets.mjs";
import { checkDrafts } from "./readers/check-drafts.mts";
import { FLOW_VERSION } from "./readers/kit.ts";

const SET = process.env.SET || "heldout-v1";
const BATCH = process.env.BATCH || "pilot";
const FREEZE = process.env.FREEZE === "1";

/**
 * What a promotion may write. Unfrozen: the pilot batch only, so the one pilot can never be widened to
 * readers it wasn't meant for. The whole set goes in only frozen.
 * @param {Record<string, string | undefined>} env
 */
export function promoteProblems(env) {
  if (env.FREEZE === "1") return [];
  return env.BATCH === "pilot" ? [] : ["an unfrozen promotion is the pilot batch only (BATCH=pilot); the whole set is promoted frozen (FREEZE=1)"];
}

/**
 * What stops a set from being frozen (plan checks 5, 7 and 8). REVIEWED=1 is Grim's to set, after he
 * has reviewed the grid and a sample of 5 readers; Claude never sets it.
 * @param {string} set @param {Record<string, string | undefined>} env @param {string | null} [logFile] @param {{ ids: string[] } | null} [caught] planted-caught.json
 */
export function freezeProblems(set, env, logFile = HELD_OUT_LOG, caught = null) {
  const problems = [];
  if ((caught?.ids?.length ?? 0) < 3) problems.push("no record that 3 planted flaws were caught (planted-caught.json, plan check 5)");
  if (env.BATCH !== "all") problems.push("freeze the whole set (BATCH=all), not one batch");
  if (env.REVIEWED !== "1") problems.push("Grim reviews the grid and a sample of 5 readers first (plan check 8); then REVIEWED=1");
  const log = logFile ? readLog(logFile) : [];
  if (!log.some((e) => e.set === set && e.tool === "pilot.mjs" && e.end && e.pass === true)) problems.push("the pilot check (pilot.mjs) hasn't logged a passing end for this set (plan check 7)");
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const refused = promoteProblems({ ...process.env, BATCH });
  if (refused.length) throw new Error(`Not promoted: ${refused.join("; ")}`);
  const { ok, lines, readers } = checkDrafts();
  if (!ok) {
    console.log(lines.join("\n"));
    throw new Error(`Not promoted: run evals/readers/check-drafts.mts and fix the drafts`);
  }
  if (FREEZE) {
    const caughtFile = new URL(`./drafts/${SET}/planted-caught.json`, import.meta.url);
    const caught = fs.existsSync(caughtFile) ? JSON.parse(fs.readFileSync(caughtFile, "utf8")) : null;
    const problems = freezeProblems(SET, { ...process.env, BATCH }, HELD_OUT_LOG, caught);
    if (problems.length) throw new Error(`Not frozen:\n- ${problems.join("\n- ")}`);
  }
  // Only the parts the set keeps, in grid (run) order.
  const cases = readers.map(({ id, label, tests, status, focus, card, tags, answers, checks, profile }) => ({ id, label, tests, status, focus, card, tags, answers, checks, profile }));
  writeHeldOutSet(SET, {
    set: SET,
    split: "held-out",
    description: `Held-out readers for stage 8 and the gates (test readers v2, decision 3.28; plan docs/quality/test-readers-v2-plan.md). ${cases.length} readers written as answers to question-flow ${FLOW_VERSION}, each with a card, answers and a profile. Never studied one by one.`,
    rubric: "docs/quality/readiness-bar.md",
    flowVersion: FLOW_VERSION,
    frozen: FREEZE,
    cases,
  });
  const by = (key, values) => values.map((v) => `${v} ${cases.filter((c) => c.tags[key] === v).length}`).join(", ");
  console.log(`Promoted ${cases.length} readers to held-out set ${SET} (${FREEZE ? "frozen" : "not frozen"}).\n  doorways: ${by("doorway", DOORWAYS)}\n  ${by("difficulty", ["ordinary", "hard"])}`);
  if (FREEZE) console.log(`Remove evals/drafts/${SET}/ in the same PR (plan build notes).`);
}
