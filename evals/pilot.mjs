// The pilot check (plan, "Pilot"; decision 3.28): after the one pilot run of an unfrozen held-out set
// through today's engine, reports pass or fail per check as totals. Never the picks, a reader's id
// or a label. Free: no model calls.
//
//   PURPOSE=pilot SET=heldout-v1 RUN=heldout-v1-pilot.json node --import ./tests/support/resolve.mts evals/pilot.mjs
//
// Reader-side checks (a failure is a reader defect, fixed in the drafts): the profile is valid and
// the brief renders. Engine outcomes (recorded, never "fixed"; the engine is never changed for a
// held-out reader): three picks, or a clean 422 (the length rule left under 3 books) or 502.
import fs from "node:fs";
import { loadSet, logHeldOutEnd } from "./sets.mjs";
import { validateProfile } from "../lib/engine/profile/validateProfile.ts";
import { renderBrief } from "../lib/engine/profile/renderBrief.ts";

/**
 * @param {Array<{ id: string, profile: unknown }>} cases
 * @param {{ set: string, results: Array<{ id: string, picks?: unknown[], error?: any }> }} run
 */
export function pilotReport(cases, run) {
  const results = new Map(run.results.map((r) => [r.id, r]));
  const brief = (p) => {
    try {
      return renderBrief(p).includes("<reader_profile>");
    } catch {
      return false;
    }
  };
  const valid = cases.map((c) => validateProfile(c.profile));
  const outcome = (r) => {
    if (!r) return "not run";
    if (Array.isArray(r.picks) && r.picks.length === 3) return "three picks";
    const code = r.error?.error?.code;
    if (code === "not_enough_books") return "clean 422: under 3 books fit the length";
    if (code === "no_grounded_picks") return "clean 502: no grounded picks";
    if (code === "upstream_error") return "clean 502: the model service failed (rerun with RESUME=1)";
    return "other: not a clean result";
  };
  const outcomes = cases.map((c) => outcome(results.get(c.id)));
  const readerSide = {
    "profile valid": valid.filter((v) => v.ok).length,
    "brief renders": valid.filter((v) => v.ok && brief(v.profile)).length,
  };
  const clean = outcomes.filter((o) => o === "three picks" || o.startsWith("clean 422") || o === "clean 502: no grounded picks").length;
  const serviceFailed = outcomes.some((o) => o.startsWith("clean 502: the model service"));
  const pass = Object.values(readerSide).every((n) => n === cases.length) && clean === cases.length;
  // Totals only, and no count small enough to point at one reader: the engine's outcomes are shown as
  // "three picks" against "a clean 422 or 502", each as a number only when both sides have 5 or more.
  const three = outcomes.filter((o) => o === "three picks").length;
  const rest = clean - three;
  const shown = three >= 5 && rest >= 5 ? `three picks ${three}, a clean 422 or 502 ${rest}` : rest === 0 ? `three picks ${three}` : three >= 5 ? "three picks for most; under 5 a clean 422 or 502" : "a clean 422 or 502 for 5 or more";
  const lines = [
    `Pilot check, set ${run.set} (${cases.length} readers; totals only)`,
    ...Object.entries(readerSide).map(([k, n]) => `  ${n === cases.length ? "pass" : "FAIL"}  ${k}: ${n}/${cases.length}`),
    `  ${clean === cases.length ? "pass" : "FAIL"}  ran cleanly: ${clean}/${cases.length}${clean === cases.length ? ` (${shown})` : ""}`,
    ...(serviceFailed ? ["        the model service failed on some readers: rerun with RESUME=1 (same command)"] : []),
    pass ? "All pass." : "Not yet: reader-side failures are fixed in the drafts; a service failure is rerun with RESUME=1; engine outcomes are recorded as they are.",
  ];
  return { pass, lines, outcomes: { cleanly: clean, of: cases.length, engine: shown } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const SET = process.env.SET || "heldout-v1";
  const RUN = process.env.RUN || `${SET}-pilot.json`;
  if (!RUN.startsWith("heldout-")) throw new Error("RUN names the pilot's results file, which starts with heldout-");
  if (process.env.PURPOSE !== "pilot") throw new Error("pilot.mjs checks the pilot: set PURPOSE=pilot");
  const set = loadSet(SET, { tool: "pilot.mjs" });
  const runFile = new URL(`./results/${RUN}`, import.meta.url);
  if (!fs.existsSync(runFile)) throw new Error(`No pilot results at evals/results/${RUN}: run evals/run.mjs with PURPOSE=pilot first`);
  const run = JSON.parse(fs.readFileSync(runFile, "utf8"));
  if (run.set !== SET) throw new Error(`${RUN} is from set ${run.set}, not ${SET}`);
  const { pass, lines, outcomes } = pilotReport(set.cases, run);
  console.log(lines.join("\n"));
  logHeldOutEnd(SET, "pilot.mjs", "$0 (no model calls)", undefined, { pass, ...outcomes });
}
