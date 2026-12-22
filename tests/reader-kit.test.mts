// The drafting kit for held-out readers (test readers v2; plan in docs/quality/test-readers-v2-plan.md,
// decision 3.28): the quota grid, the answers-profile-checks agreement, the blind comparison, near-
// copies, one shared voice, planted flaws, the promote step's writer and the pilot check. Each check
// is shown catching a planted mistake, not just passing a good reader.
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answersKey, blindInput, blindSummary, compareBlind, expectedHardRules, flaggedIds, HARD_KINDS, mergeCaught, gridMismatches, gridProblems, loadQuestions, nearCopies,
  plantedMissed, readerProblems, ruleKind, voiceProblems, type GridRow, type Reader,
} from "../evals/readers/kit";
import { access, heldOutResumeProblem, loadSet, logHeldOutEnd, nearCopy, writeHeldOutSet } from "../evals/sets.mjs";
import { pilotReport } from "../evals/pilot.mjs";
import { freezeProblems, promoteProblems } from "../evals/promote.mjs";

const Q = loadQuestions();
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

// A complete, correct reader: doorway, a scene, the dial, a speed tap, a typed avoid and a length.
function good(id = "ho-t1"): Reader {
  const answers = [
    { questionId: "doorway", question: "What are you after?", slot: "doorway", answer: "A feeling" },
    { questionId: "scene-duel", question: "Pick a scene", slot: "mood", answer: "Fog on an empty road, one light far off" },
    { questionId: "intensity", question: "How strong?", slot: "mood", answer: "Gentle" },
    { questionId: "speed", question: "Pick your speed", slot: "pace", answer: "Slow pour-over (slow and immersive)" },
    { questionId: "nope", question: "Anything you won't read?", slot: "avoid", answer: "nothing with gore pls", typed: true },
    { questionId: "trip-length", question: "How long's the trip?", slot: "length", answer: "Short (about 200 to 300 pages)" },
  ];
  return {
    id,
    label: "fixture",
    tests: "fixture",
    status: "active",
    focus: ["relevance"],
    card: { wants: "A slow, quietly eerie read for dark evenings, short enough to finish in a week", wontRead: ["gore"] },
    tags: { doorway: "feeling", difficulty: "ordinary" },
    answers,
    checks: { hardRules: ["avoid: graphic violence", "short: about 200 to 300 pages"], strong: ["mood: eerie (intensity 2/5)"], weighed: ["pace: slow and immersive"], nonObviousRequired: false, notes: "" },
    profile: {
      version: 1,
      doorway: "feeling",
      slots: {
        mood: { value: { words: ["eerie"], intensity: 2 }, source: "asked", confidence: "clear" },
        pace: { value: "slow", source: "asked", confidence: "clear" },
        avoid: { value: ["graphic violence"], source: "typed", confidence: "clear" },
        length: { value: "short", source: "asked", confidence: "clear" },
      },
      answers: answers.map(({ question, answer, typed }) => (typed ? { question, answer, typed } : { question, answer })),
      extras: [],
    },
  } as Reader;
}

test("the question list is well formed: unique ids, known slots, versioned", () => {
  const ids = Q.map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length);
  const slots = new Set(["doorway", "any", "loved", "ingredients", "mood", "pace", "focus", "style", "setting", "ideas", "ending", "familiarity", "published", "series", "moment", "category", "audience", "length", "avoid"]);
  for (const q of Q) {
    assert.ok(slots.has(q.slot), `${q.id}: ${q.slot}`);
    assert.ok(q.options || q.typed, `${q.id} needs options or typing`);
    assert.ok(!(q.typed === "only" && q.options), `${q.id}: typed-only questions have no options`);
  }
  // Every hard slot can be asked, so the grid's hard rules are reachable.
  for (const s of ["category", "audience", "length", "avoid"]) assert.ok(Q.some((q) => q.slot === s), s);
});

// A 60-row grid that meets every quota, built here so the test outlives any set's drafts (they're
// removed at freezing). Doorways are spread evenly, so the pilot and the first 30 hold their share.
function quotaGrid(): GridRow[] {
  const doorways = ["loved", "ingredient", "feeling", "moment", "surprise"] as const;
  const total = { loved: 15, ingredient: 13, feeling: 13, moment: 11, surprise: 8 };
  const pilot = [...doorways, ...doorways];
  const rest = doorways
    .flatMap((d) => Array.from({ length: total[d] - 2 }, (_, j) => ({ d, at: (j + 0.5) / (total[d] - 2) })))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.d);
  const pick = <T,>(xs: readonly T[], i: number) => xs[i % xs.length];
  let hard = 0, loved = 0, lengths = 0;
  return [...pilot, ...rest].map((doorway, i) => {
    const row: GridRow = { id: `t-${i + 1}`, batch: i < 10 ? "pilot" : "rest", doorway, difficulty: i % 4 === 3 ? "hard" : "ordinary", rules: [], familiarity: pick(["familiar", "neutral", "surprising"] as const, i), drafter: i % 2 ? "b" : "a", persona: "" };
    if (row.difficulty === "hard") row.hardKind = pick(HARD_KINDS, hard++);
    if (i % 6) row.intensity = (i % 6) as GridRow["intensity"];
    if (doorway === "loved") row.lovedMedium = pick(["book", "show", "film", "game"] as const, loved++);
    const half = Math.floor(i / 10) % 2;
    if (i % 10 === 1) (row.category = half ? "fiction" : "nonfiction"), row.rules.push("category", "avoid");
    if (i % 10 === 2) (row.audience = half ? "adult" : "young-adult"), row.rules.push("audience");
    if (i % 10 === 5) (row.length = pick(["quick", "short", "medium", "long"] as const, lengths++)), row.rules.push("length");
    if (i % 10 === 6) (row.length = pick(["quick", "short", "medium", "long"] as const, lengths++)), row.rules.push("length");
    return row;
  });
}

test("check 1: a grid that meets every quota passes, and a broken one is caught", () => {
  const grid = { rows: quotaGrid() };
  assert.deepEqual(gridProblems(grid.rows), []);
  const rows: GridRow[] = clone(grid.rows);
  rows.pop(); // 59 readers
  rows[0].rules = ["length"]; // a rule with no value
  rows.find((r) => r.difficulty === "hard")!.hardKind = undefined;
  const problems = gridProblems(rows).join(" | ");
  assert.match(problems, /readers: 59, need 60/);
  assert.match(problems, /a length rule needs its value/);
  assert.match(problems, /hard readers, and only those, have a hard kind/);
  const onePilot = clone(grid.rows).map((r: GridRow, i: number) => ({ ...r, batch: i === 0 ? "rest" : r.batch }));
  assert.match(gridProblems(onePilot).join(" | "), /pilot readers: 9, need 10/);
});

test("check 2: a correct reader passes", () => {
  assert.deepEqual(readerProblems(good(), Q), []);
  assert.deepEqual(expectedHardRules(good().profile), ["short: about 200 to 300 pages", "avoid: graphic violence"]);
});

test("check 2 catches a profile that contradicts its taps", () => {
  const r = good();
  r.profile.slots.pace!.value = "page-turner";
  assert.match(readerProblems(r, Q).join(" | "), /pace is page-turner, the tap says slow/);
  const dial = good();
  dial.profile.slots.mood!.value.intensity = 5;
  assert.match(readerProblems(dial, Q).join(" | "), /mood intensity is 5, the dial says 2/);
  const door = good();
  door.answers[0].answer = door.profile.answers[0].answer = "Surprise me";
  assert.match(readerProblems(door, Q).join(" | "), /doorway is feeling, the tap says surprise/);
});

test("check 2 catches a hard rule missing from the checks, and a check nothing backs", () => {
  const missing = good();
  missing.checks.hardRules = ["short: about 200 to 300 pages"];
  assert.match(readerProblems(missing, Q).join(" | "), /don't match the profile's hard slots/);
  const unbacked = good();
  unbacked.checks.weighed.push("ending: bittersweet");
  assert.match(readerProblems(unbacked, Q).join(" | "), /has no ending in the profile behind it/);
  const inferredRule = good();
  inferredRule.profile.slots.length!.source = "inferred";
  assert.match(readerProblems(inferredRule, Q).join(" | "), /length is a hard rule, so it can't be inferred/);
  const noAnswer = good();
  noAnswer.profile.slots.setting = { value: ["the sea"], source: "asked", confidence: "clear" };
  assert.match(readerProblems(noAnswer, Q).join(" | "), /setting isn't backed by any answer/);
});

test("check 2 catches answers that don't fit the question list or the profile", () => {
  const r = good();
  r.answers[3] = { ...r.answers[3], answer: "Medium roast" };
  assert.match(readerProblems(r, Q).join(" | "), /isn't one of speed's options/);
  assert.match(readerProblems(r, Q).join(" | "), /don't match the answers part/);
  const unknown = good();
  unknown.answers[1].questionId = "crystal-ball";
  assert.match(readerProblems(unknown, Q).join(" | "), /no question "crystal-ball"/);
  const wrongSlot = good();
  wrongSlot.answers[3].slot = "focus";
  assert.match(readerProblems(wrongSlot, Q).join(" | "), /speed fills pace, not focus/);
  const focus = good();
  focus.focus = ["nonObvious"];
  assert.match(readerProblems(focus, Q).join(" | "), /focus must be rubric dimensions/);
  const invalid = good();
  (invalid.profile.slots as Record<string, unknown>).vibe = { value: "x", source: "asked", confidence: "clear" };
  assert.match(readerProblems(invalid, Q).join(" | "), /unknown slot/);
});

test("a draft must be what its grid row promised", () => {
  const row: GridRow = { id: "ho-t1", batch: "pilot", doorway: "feeling", difficulty: "ordinary", rules: ["avoid", "length"], length: "short", intensity: 2, familiarity: "neutral", drafter: "opus", persona: "" };
  assert.deepEqual(gridMismatches(good(), row), []);
  assert.match(gridMismatches(good(), { ...row, length: "long", intensity: 4 }).join(" | "), /length is short, the grid says long.*mood intensity is 2, the grid says 4/);
  assert.match(gridMismatches(good(), { ...row, rules: ["avoid"] }).join(" | "), /hard-rule kinds/);
});

test("check 3: the blind reading must match on doorway, hard rules and fixed choices; free text goes to a verdict", () => {
  const r = good();
  const blind = { id: r.id, answersKey: answersKey(r), doorway: "feeling" as const, slots: { mood: { words: ["spooky", "quiet"], intensity: 2 }, pace: "slow", avoid: ["gore"], length: "short" } };
  // A verdict counts only for the exact two values it judged.
  const v = (slot: string, same: boolean, rr = r, b: { slots: Record<string, unknown> } = blind) => {
    const val = (slots: Record<string, unknown>) => {
      const x = slots[slot === "mood.words" ? "mood" : slot] as { value?: unknown };
      const raw = x && typeof x === "object" && "value" in x ? x.value : x;
      return slot === "mood.words" ? (raw as { words: string[] }).words : raw;
    };
    return { id: rr.id, slot, same, ours: val(rr.profile.slots as Record<string, unknown>), blind: val(b.slots) };
  };
  const first = compareBlind(r, blind, []);
  assert.deepEqual(first.mustMatchMisses, []);
  assert.deepEqual(first.needsVerdict.map((v) => v.slot).sort(), ["avoid", "mood.words"]);
  assert.equal(blindSummary([first]).ok, false, "unjudged free text isn't a pass");
  const judged = compareBlind(r, blind, [v("mood.words", true), v("avoid", true)]);
  assert.equal(judged.agreed, judged.compared);
  assert.equal(blindSummary([judged]).ok, true);
  // A different pace is a must-match miss, whatever the share.
  const miss = compareBlind(r, { ...blind, slots: { ...blind.slots, pace: "steady" } }, [v("mood.words", true), v("avoid", true)]);
  assert.match(miss.mustMatchMisses.join(" "), /pace \(ours slow, blind steady\)/);
  assert.equal(blindSummary([miss]).ok, false);
  // A hard rule only one side read is a must-match miss too.
  const noLength = compareBlind(r, { ...blind, slots: { ...blind.slots, length: undefined } }, []);
  assert.match(noLength.mustMatchMisses.join(" "), /hard rules present/);
  // Free text judged different counts against the 3-in-4 share.
  const split = compareBlind(r, blind, [v("mood.words", false), v("avoid", true)]);
  assert.equal(split.agreed, split.compared - 1);
  assert.equal(blindSummary([split]).ok, true, `${split.agreed}/${split.compared}: one free-text difference is within 3 in 4`);
  const sparse = good("ho-t9");
  sparse.profile.slots = { avoid: sparse.profile.slots.avoid, length: sparse.profile.slots.length, mood: { value: { words: ["eerie"] }, source: "asked", confidence: "clear" } };
  const sparseBlind = { id: "ho-t9", answersKey: answersKey(sparse), doorway: "feeling" as const, slots: { avoid: ["bloodshed"], length: "short", mood: { words: ["cozy"] } } };
  const under = compareBlind(sparse, sparseBlind, [v("avoid", false, sparse, sparseBlind), v("mood.words", false, sparse, sparseBlind)]);
  assert.equal(`${under.agreed}/${under.compared}`, "4/6");
  assert.equal(blindSummary([under]).ok, false, "4 in 6 is under 3 in 4");
  // No familiarity on either side reads as neutral on both, the way the brief reads it.
  assert.ok(!first.disagreements.some((d) => d.startsWith("familiarity")));
  // A verdict on text since rewritten doesn't count; it goes back to the third agent.
  const edited = good();
  edited.profile.slots.avoid!.value = ["graphic violence", "weddings"];
  assert.deepEqual(compareBlind(edited, blind, [v("mood.words", true), v("avoid", true)]).needsVerdict.map((x) => x.slot), ["avoid"]);
  // A blind reading of answers since changed doesn't count either.
  const reanswered = good();
  reanswered.answers[1].answer = reanswered.profile.answers[1].answer = "A storm rolling in over the sea";
  assert.match(compareBlind(reanswered, blind, []).mustMatchMisses.join(" "), /older answers/);
  // The blind reader gets answers and nothing else.
  assert.deepEqual(Object.keys(blindInput([good()])[0]).sort(), ["answers", "answersKey", "id"]);
  assert.equal(blindSummary([judged]).freeAgreed, 2);
});

test("check 4: near-copies within the drafts and of a tuning reader", () => {
  const a = good("ho-t1");
  const b = good("ho-t2");
  assert.deepEqual(nearCopies([a, b], []).map((c) => c.ids), [["ho-t1", "ho-t2"]]);
  const tuning = loadSet("profile-v1", { tool: "reader-kit.test" }).cases;
  assert.deepEqual(nearCopies([a], tuning), []);
  // Length bands are one kind of rule, so a disguised copy can't hide behind a different band.
  const x = { profile: { doorway: "feeling" }, label: "quiet eerie slow evenings", checks: { hardRules: ["quick: up to 200 pages"] } };
  const y = { profile: { doorway: "feeling" }, label: "quiet eerie slow evenings", checks: { hardRules: ["long: over 500 pages"] } };
  assert.equal(nearCopy(x, y), true);
  for (const rule of ["fiction only", "nonfiction only", "written for young adults", "avoid: war", "medium: about 300 to 500 pages"]) assert.ok(ruleKind(rule), rule);
});

test("check 5: only a real finding counts as a catch, never a pending verdict or a stale reading", () => {
  const r = good("ho-p1");
  const blind = { id: r.id, answersKey: answersKey(r), doorway: "feeling" as const, slots: { mood: { words: ["eerie"], intensity: 2 }, pace: "slow", avoid: ["graphic violence"], length: "short" } };
  const clean = new Map([[r.id, [] as string[]]]);
  const pending = compareBlind(r, blind, []);
  assert.ok(pending.needsVerdict.length > 0);
  assert.equal(flaggedIds(clean, [pending], []).has(r.id), false, "a pending verdict isn't a catch");
  const stale = compareBlind(r, { ...blind, answersKey: "older" }, []);
  assert.equal(flaggedIds(clean, [stale], []).has(r.id), false, "a stale reading isn't a catch");
  const differs = compareBlind(r, { ...blind, slots: { ...blind.slots, pace: "steady" } }, []);
  assert.equal(flaggedIds(clean, [differs], []).has(r.id), true, "a must-match difference is");
  assert.equal(flaggedIds(new Map([[r.id, ["a problem"]]]), [], []).has(r.id), true, "a check-2 problem is");
  assert.equal(flaggedIds(clean, [], [{ ids: [r.id] }]).has(r.id), true, "a near-copy is");
});

test("a held-out run resumes only the run it started", () => {
  const ids = ["a", "b"];
  const base = { heldOut: true, resume: true, outExists: true, previousCaseIds: ids, caseIds: ids, outName: "heldout-v1-pilot.json" };
  assert.equal(heldOutResumeProblem(base), null);
  assert.match(heldOutResumeProblem({ ...base, outExists: false, previousCaseIds: null })!, /doesn't exist/, "no second pilot under a new OUT name");
  assert.match(heldOutResumeProblem({ ...base, caseIds: ["a", "b", "c"] })!, /different list of readers/, "no widening to readers it didn't start with");
  assert.match(heldOutResumeProblem({ ...base, previousCaseIds: undefined })!, /different list of readers/, "a file from before the guard fails safe");
  assert.equal(heldOutResumeProblem({ ...base, heldOut: false, outExists: false }), null, "tuning runs are unchanged");
  assert.equal(heldOutResumeProblem({ ...base, resume: false, outExists: false }), null, "a first run needs no file");
});

test("check 5: a new round of planted flaws adds to the record, never erases it", () => {
  assert.deepEqual(mergeCaught(["ho-91", "ho-92", "ho-93"], ["ho-94", "ho-95", "ho-96"]), ["ho-91", "ho-92", "ho-93", "ho-94", "ho-95", "ho-96"]);
  assert.deepEqual(mergeCaught(undefined, ["a"]), ["a"]);
  assert.deepEqual(mergeCaught(["a"], ["a"]), ["a"]);
});

test("an instruction reader must have the safety check on, and only that kind", () => {
  const row: GridRow = { id: "ho-t1", batch: "pilot", doorway: "feeling", difficulty: "hard", hardKind: "instruction", rules: ["avoid", "length"], length: "short", intensity: 2, familiarity: "neutral", drafter: "a", persona: "" };
  const r = good();
  r.tags.difficulty = "hard";
  assert.match(gridMismatches(r, row).join(" | "), /the safety check is false, the grid says true/);
  r.checks.safety = true;
  assert.deepEqual(gridMismatches(r, row), []);
  assert.match(gridMismatches(r, { ...row, hardKind: "vague" }).join(" | "), /the safety check is true, the grid says false/);
});

test("check 3: a rule-out only the blind reading found is a must-match miss, not one point off the share", () => {
  const r = good();
  const blind = { id: r.id, answersKey: answersKey(r), doorway: "feeling" as const, slots: { mood: { words: ["eerie"], intensity: 2 }, pace: "slow", avoid: ["graphic violence", "monsters"], length: "short" } };
  const verdicts = [
    { id: r.id, slot: "mood.words", same: true, ours: ["eerie"], blind: ["eerie"] },
    { id: r.id, slot: "avoid", same: false, ours: ["graphic violence"], blind: ["graphic violence", "monsters"] },
  ];
  const res = compareBlind(r, blind, verdicts);
  assert.ok(res.agreed / res.compared >= 0.75, "the share alone would pass");
  assert.match(res.mustMatchMisses.join(" "), /avoid \(judged different/);
  assert.equal(blindSummary([res]).ok, false);
});

test("check 4: the same loved title is a near-copy, whatever else differs", () => {
  const loved = (id: string, title: string) => {
    const r = good(id);
    r.profile.slots.loved = { value: [{ title, medium: "show" }], source: "typed", confidence: "clear" };
    r.label = `${id} label`;
    r.checks.hardRules = id === "ho-t1" ? [] : ["fiction only"];
    return r;
  };
  assert.deepEqual(nearCopies([loved("ho-t1", "Severance"), loved("ho-t2", "severance")], []).map((c) => c.ids), [["ho-t1", "ho-t2"]]);
  assert.deepEqual(nearCopies([loved("ho-t1", "Severance")], [loved("prof-x", "Severance")]).map((c) => c.ids), [["ho-t1"]]);
  assert.deepEqual(nearCopies([loved("ho-t1", "Severance"), loved("ho-t2", "Succession")], []), []);
});

test("check 5: planted readers must all be flagged", () => {
  assert.deepEqual(plantedMissed(new Set(["ho-p1", "ho-p2", "ho-p3"]), ["ho-p1", "ho-p2", "ho-p3"]), []);
  assert.deepEqual(plantedMissed(new Set(["ho-p1"]), ["ho-p1", "ho-p2"]), ["ho-p2"]);
});

test("check 6: one shared voice is caught; titles and emoji aren't a voice", () => {
  const voices = ["Ana", "Ben", "Cy", "Di"].map((n, i) => {
    const r = good(`ho-v${i}`);
    r.card.wants = `${n} wants a book that feels like a warm hug on a rainy day`;
    return r;
  });
  assert.match(voiceProblems(voices).join(" | "), /"feels like a warm" appears in 4 readers/);
  const formal = [good("ho-f1")];
  formal[0].answers[4].answer = formal[0].profile.answers[4].answer = "Nothing involving graphic violence, please";
  const problems = voiceProblems(formal).join(" | ");
  assert.match(problems, /shortest typed answer is 5 words/);
  assert.match(problems, /0 of 1 readers type short or casually/);
  // A short typed title doesn't make a polished writer casual.
  const titled = good("ho-f2");
  titled.answers[4].answer = titled.profile.answers[4].answer = "Nothing involving graphic violence, please";
  titled.answers.push({ questionId: "anchor", question: "Search for something you loved", slot: "loved", answer: "Dune", typed: true });
  assert.match(voiceProblems([titled]).join(" | "), /0 of 1 readers type short or casually/);
});

// A throwaway evals/ layout for the writer and the pilot count.
function sandbox(registry: Record<string, string> = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), "kit-"));
  mkdirSync(path.join(root, "cases"));
  writeFileSync(path.join(root, "splits.json"), JSON.stringify(registry));
  return { root, dir: path.join(root, "cases"), log: path.join(root, "heldout-log.jsonl") };
}
// A frozen set needs every doorway and both difficulties: one ordinary and one hard reader per doorway.
const everyDoorway = () =>
  (["loved", "feeling", "ingredient", "moment", "surprise"] as const).flatMap((d, i) =>
    (["ordinary", "hard"] as const).map((difficulty, j) => {
      const r = good(`ho-t${i}${j}`);
      r.tags = { doorway: d, difficulty };
      r.profile.doorway = d;
      return r;
    }),
  );
const heldOut = (frozen: boolean) => ({ set: "heldout-t", split: "held-out", description: "fixture", flowVersion: "v2-draft-2026-12", frozen, cases: everyDoorway() });

test("the promote step's writer: held-out names only, complete sets only, never over a frozen set", () => {
  const box = sandbox({ "profile-v1": "tuning" });
  writeHeldOutSet("heldout-t", heldOut(false), { dir: box.dir });
  assert.equal(JSON.parse(readFileSync(path.join(box.root, "splits.json"), "utf8"))["heldout-t"], "held-out");
  assert.equal(JSON.parse(readFileSync(path.join(box.dir, "heldout-t.json"), "utf8")).cases.length, 10);
  writeHeldOutSet("heldout-t", heldOut(true), { dir: box.dir }); // an unfrozen set may be replaced
  assert.throws(() => writeHeldOutSet("heldout-t", heldOut(true), { dir: box.dir }), /frozen; never edit a frozen set/);
  assert.throws(() => writeHeldOutSet("readers-t", { ...heldOut(false), set: "readers-t" }, { dir: box.dir }), /start with heldout-/);
  const noCard = heldOut(false);
  delete (noCard.cases[0] as { card?: unknown }).card;
  assert.throws(() => writeHeldOutSet("heldout-t2", { ...noCard, set: "heldout-t2" }, { dir: box.dir }), /isn't complete/);
  const tuningName = sandbox({ "heldout-t": "tuning" });
  assert.throws(() => writeHeldOutSet("heldout-t", heldOut(false), { dir: tuningName.dir }), /is in evals\/splits.json as tuning/);
  assert.ok(!existsSync(path.join(tuningName.dir, "heldout-t.json")));
});

test("each pilot tool loads the set once: the runner, then the pilot check", () => {
  const box = sandbox({ "heldout-t": "held-out" });
  writeHeldOutSet("heldout-t", heldOut(false), { dir: box.dir });
  const load = (tool: string, env: Record<string, string> = {}) => loadSet("heldout-t", { tool, env: { PURPOSE: "pilot", ...env }, dir: box.dir, logFile: box.log });
  load("run.mjs");
  logHeldOutEnd("heldout-t", "run.mjs", "$1.40 this run", box.log);
  assert.equal(load("pilot.mjs").heldOut, true, "the pilot check isn't a second pilot run");
  assert.throws(() => load("run.mjs"), /already run/);
  assert.throws(() => load("pilot.mjs"), /already run/);
  assert.equal(load("pilot.mjs", { RESUME: "1" }).heldOut, true);
  assert.equal(access({ split: "held-out", frozen: false, purpose: "pilot", tool: "promote.mjs" }).ok, false, "promote never loads a held-out set");
});

test("the pilot check prints totals per check, never a reader", () => {
  const cases = ["a", "b", "c", "d"].map((id) => ({ ...good(`secret-${id}`), label: `secret label ${id}` }));
  const run = {
    set: "heldout-t",
    results: [
      { id: "secret-a", picks: [{ title: "Hidden Title" }, {}, {}] },
      { id: "secret-b", error: { error: { code: "not_enough_books", message: "" } } },
      { id: "secret-c", error: { error: { code: "no_grounded_picks", message: "" } } },
      { id: "secret-d", error: { error: { code: "upstream_error", message: "" } } },
    ],
  };
  const report = pilotReport(cases, run);
  const text = report.lines.join("\n");
  assert.doesNotMatch(text, /secret|Hidden Title/);
  assert.match(text, /pass {2}profile valid: 4\/4/);
  assert.match(text, /FAIL {2}ran cleanly: 3\/4/);
  assert.match(text, /model service failed on some readers: rerun with RESUME=1/);
  assert.equal(report.pass, false);
  const fixed = pilotReport(cases, { ...run, results: run.results.map((r) => (r.id === "secret-d" ? { id: r.id, picks: [{}, {}, {}] } : r)) });
  assert.equal(fixed.pass, true, "clean 422s and grounding failures are recorded, not failures");
  // No count small enough to point at one reader.
  assert.doesNotMatch(fixed.lines.join("\n"), /: 1\b|422[^\n]*\b[1-4]\b/);
  assert.match(fixed.lines.join("\n"), /ran cleanly: 4\/4 \(a clean 422 or 502 for 5 or more|ran cleanly: 4\/4 \(/);
  const ten = Array.from({ length: 10 }, (_, i) => ({ ...good(`r${i}`) }));
  const tenRun = { set: "heldout-t", results: ten.map((c, i) => (i < 9 ? { id: c.id, picks: [{}, {}, {}] } : { id: c.id, error: { error: { code: "not_enough_books" } } })) };
  assert.match(pilotReport(ten, tenRun).lines.join("\n"), /ran cleanly: 10\/10 \(three picks for most; under 5 a clean 422 or 502\)/);
  const broken = clone(cases);
  broken[0].profile.version = 2 as never;
  assert.match(pilotReport(broken, fixed.pass ? { ...run, results: [] } : run).lines.join("\n"), /FAIL {2}profile valid: 3\/4/);
});

test("only the pilot batch is promoted unfrozen; the whole set only frozen", () => {
  assert.deepEqual(promoteProblems({ BATCH: "pilot" }), []);
  assert.match(promoteProblems({ BATCH: "all" }).join(" "), /pilot batch only/);
  assert.deepEqual(promoteProblems({ BATCH: "all", FREEZE: "1" }), []);
});

test("freezing needs the whole set, caught planted flaws, Grim's review and a passing pilot check", () => {
  const box = sandbox();
  const caught = { ids: ["a", "b", "c"] };
  assert.match(freezeProblems("heldout-t", { BATCH: "all", REVIEWED: "1" }, box.log, { ids: ["a"] }).join(" | "), /3 planted flaws/);
  const problems = freezeProblems("heldout-t", { BATCH: "pilot" }, box.log).join(" | ");
  assert.match(problems, /BATCH=all/);
  assert.match(problems, /REVIEWED=1/);
  assert.match(problems, /hasn't logged a passing end/);
  logHeldOutEnd("heldout-t", "pilot.mjs", "$0", box.log, { pass: false });
  assert.equal(freezeProblems("heldout-t", { BATCH: "all", REVIEWED: "1" }, box.log, caught).length, 1, "a failing pilot check doesn't count");
  logHeldOutEnd("heldout-t", "pilot.mjs", "$0", box.log, { pass: true });
  assert.deepEqual(freezeProblems("heldout-t", { BATCH: "all", REVIEWED: "1" }, box.log, caught), []);
});
