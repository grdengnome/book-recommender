// The drafting kit for held-out readers (test readers v2; plan in docs/quality/test-readers-v2-plan.md,
// decision 3.28). Plain functions, no model calls and no spend: the quota grid (check 1), each
// reader's answers and profile (check 2), the blind-reading comparison (check 3), near-copies
// (check 4), planted flaws (check 5) and one shared voice (check 6). check-drafts.mts runs them on
// the drafts in evals/drafts/; promote.mjs runs them again before it writes the held-out set.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LENGTH_BANDS, SLOT_SETTINGS } from "@/lib/engine/profile/slots";
import { validateProfile } from "@/lib/engine/profile/validateProfile";
import { renderBrief } from "@/lib/engine/profile/renderBrief";
import type { TasteProfile } from "@/lib/contracts/tasteProfile";
import { DOORWAYS, nearCopy, ruleKind as sharedRuleKind } from "../sets.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FLOW_VERSION = "v2-draft-2026-12";
export const AGREEMENT_BAR = 0.75; // plan check 3: at least 3 in 4 compared slots agree
export const PHRASE_WORDS = 4; // plan check 6: no phrase of 4+ words…
export const PHRASE_READERS = 3; // …in more than 3 readers
export const RUBRIC = ["relevance", "non-obviousness", "range", "real & correct", "traceability", "variety across sessions"];

// ---------- The question list ----------

export interface Question {
  id: string;
  format: string;
  question: string;
  slot: string;
  options?: Record<string, string | number | null>;
  typed?: "allowed" | "only";
  multi?: boolean;
}
export function loadQuestions(version = FLOW_VERSION): Question[] {
  const file = JSON.parse(readFileSync(path.join(HERE, `flow-${version}.json`), "utf8"));
  if (file.flowVersion !== version) throw new Error(`flow-${version}.json says it's ${file.flowVersion}`);
  return file.questions;
}

// ---------- Readers and the grid ----------

export type Doorway = "loved" | "feeling" | "ingredient" | "moment" | "surprise";
export type HardKind = "vague" | "conflict" | "casual" | "instruction" | "foreign-title" | "narrow";
export const HARD_KINDS: HardKind[] = ["vague", "conflict", "casual", "instruction", "foreign-title", "narrow"];
export type RuleKind = "category" | "audience" | "length" | "avoid";
export const RULE_KINDS: RuleKind[] = ["category", "audience", "length", "avoid"];

export interface Answer {
  questionId: string;
  question: string;
  slot: string;
  answer: string;
  typed?: boolean;
}
export interface Reader {
  id: string;
  label: string;
  tests: string;
  status: string;
  focus: string[];
  card: { wants: string; wontRead: string[] };
  tags: { doorway: Doorway; difficulty: "ordinary" | "hard" };
  answers: Answer[];
  checks: { hardRules: string[]; strong: string[]; weighed: string[]; nonObviousRequired: boolean; safety?: boolean; notes: string };
  profile: TasteProfile;
}

// One row per reader, set before anyone is written (plan, "How readers are written", step 1).
// The row order is the run order.
export interface GridRow {
  id: string;
  batch: "pilot" | "rest";
  doorway: Doorway;
  difficulty: "ordinary" | "hard";
  hardKind?: HardKind;
  rules: RuleKind[];
  category?: "fiction" | "nonfiction";
  audience?: "adult" | "young-adult";
  length?: "quick" | "short" | "medium" | "long";
  intensity?: 1 | 2 | 3 | 4 | 5;
  familiarity: "familiar" | "neutral" | "surprising";
  lovedMedium?: "book" | "show" | "film" | "game" | "comic";
  drafter: string;
  persona: string;
}

// Plan, "The set". The full set's shape; the pilot is its first rows.
export const QUOTA = {
  size: 60,
  doorways: { loved: 15, ingredient: 13, feeling: 13, moment: 11, surprise: 8 } as Record<Doorway, number>,
  lovedNotBook: 4,
  perRuleKind: 6,
  twoRuleKinds: 4,
  perLengthBand: 2,
  youngAdult: 2,
  nonfiction: 2,
  perIntensity: 4,
  perFamiliarity: 10,
  hard: 15,
  perHardKind: 2,
  drafters: 2,
  pilot: { size: 10, perDoorway: 2 },
};

const count = <T>(xs: T[], f: (x: T) => boolean) => xs.filter(f).length;

/** Check 1, on the grid: every quota in the plan, before anyone is written. */
export function gridProblems(rows: GridRow[]): string[] {
  const p: string[] = [];
  const need = (got: number, want: number, what: string, exact = false) => {
    if (exact ? got !== want : got < want) p.push(`${what}: ${got}, need ${exact ? "" : "at least "}${want}`);
  };
  need(rows.length, QUOTA.size, "readers", true);
  if (new Set(rows.map((r) => r.id)).size !== rows.length) p.push("ids: each row needs its own id");
  for (const d of DOORWAYS as Doorway[]) need(count(rows, (r) => r.doorway === d), QUOTA.doorways[d], `doorway ${d}`, true);
  need(count(rows, (r) => r.doorway === "loved" && ["show", "film", "game"].includes(r.lovedMedium ?? "")), QUOTA.lovedNotBook, "loved: a show, film or game");
  for (const k of RULE_KINDS) need(count(rows, (r) => r.rules.includes(k)), QUOTA.perRuleKind, `hard rule ${k}`);
  need(count(rows, (r) => new Set(r.rules).size >= 2), QUOTA.twoRuleKinds, "two hard rules at once");
  for (const b of Object.keys(LENGTH_BANDS)) need(count(rows, (r) => r.length === b), QUOTA.perLengthBand, `length ${b}`);
  need(count(rows, (r) => r.audience === "young-adult"), QUOTA.youngAdult, "young-adult");
  need(count(rows, (r) => r.category === "nonfiction"), QUOTA.nonfiction, "nonfiction");
  for (const i of [1, 2, 3, 4, 5]) need(count(rows, (r) => r.intensity === i), QUOTA.perIntensity, `mood intensity ${i}`);
  for (const f of ["familiar", "neutral", "surprising"]) need(count(rows, (r) => r.familiarity === f), QUOTA.perFamiliarity, `familiarity ${f}`);
  need(count(rows, (r) => r.difficulty === "hard"), QUOTA.hard, "hard readers", true);
  for (const k of HARD_KINDS) need(count(rows, (r) => r.hardKind === k), QUOTA.perHardKind, `hard case ${k}`);
  need(new Set(rows.map((r) => r.drafter)).size, QUOTA.drafters, "drafting models");
  for (const r of rows) {
    // A row's rule kinds and its values say the same thing, and only hard readers have a hard kind.
    const valued: RuleKind[] = [...(r.category ? ["category" as const] : []), ...(r.audience ? ["audience" as const] : []), ...(r.length ? ["length" as const] : [])];
    for (const k of valued) if (!r.rules.includes(k)) p.push(`${r.id}: has a ${k} value but no ${k} rule`);
    for (const k of r.rules) if (k !== "avoid" && !valued.includes(k)) p.push(`${r.id}: a ${k} rule needs its value`);
    if ((r.difficulty === "hard") !== (r.hardKind !== undefined)) p.push(`${r.id}: hard readers, and only those, have a hard kind`);
    if ((r.doorway === "loved") !== (r.lovedMedium !== undefined)) p.push(`${r.id}: loved readers, and only those, have a medium`);
  }
  // The pilot is the first rows: 2 per doorway (plan, step 5).
  const pilot = rows.filter((r) => r.batch === "pilot");
  need(pilot.length, QUOTA.pilot.size, "pilot readers", true);
  for (const d of DOORWAYS as Doorway[]) need(count(pilot, (r) => r.doorway === d), QUOTA.pilot.perDoorway, `pilot doorway ${d}`, true);
  if (rows.slice(0, pilot.length).some((r) => r.batch !== "pilot")) p.push("run order: the pilot readers come first");
  // Stage 8's early stop (build notes): the first 30 hold at least half (rounded down) of each doorway's
  // and difficulty's readers, the same rule evals/sets.mjs applies at freezing. Rounding up for every
  // group at once is impossible: 8+7+7+6+4 doorway places, or 23+8 difficulty places, is over 30.
  const first = rows.slice(0, 30);
  for (const [key, values] of [["doorway", DOORWAYS], ["difficulty", ["ordinary", "hard"]]] as const)
    for (const v of values) {
      const need = Math.max(1, Math.floor(count(rows, (r) => r[key] === v) / 2));
      const got = count(first, (r) => r[key] === v);
      if (got < need) p.push(`run order: ${got} ${v} in the first 30, need at least ${need}`);
    }
  return p;
}

// ---------- Check 2: answers, profile and checks agree ----------

/** The exact hard-rule check strings a profile's hard slots promise (the brief's own wording). */
export function expectedHardRules(profile: TasteProfile): string[] {
  const s = profile.slots;
  const out: string[] = [];
  if (s.category) out.push(SLOT_SETTINGS.category.values![s.category.value]);
  if (s.audience) out.push(SLOT_SETTINGS.audience.values![s.audience.value]);
  if (s.length) out.push(LENGTH_BANDS[s.length.value].words);
  for (const a of s.avoid?.value ?? []) out.push(`avoid: ${a}`);
  return out;
}

/** The kind of a hard-rule check string: avoid, length, category or audience (one definition, in evals/sets.mjs). */
export function ruleKind(rule: string): RuleKind | null {
  const k = sharedRuleKind(rule);
  return (RULE_KINDS as string[]).includes(k) ? (k as RuleKind) : null;
}

// Which slot a strong or weighed check speaks for (the tuning set's wording).
const CHECK_SLOTS: Array<[RegExp, string]> = [
  [/^mood:/, "mood"],
  [/^ingredient:/, "ingredients"],
  [/^setting:/, "setting"],
  [/^pace:/, "pace"],
  [/^people or plot:/, "focus"],
  [/^style:/, "style"],
  [/^think or escape:/, "ideas"],
  [/^ending:/, "ending"],
  [/^published:/, "published"],
  [/^standalone|^series/, "series"],
  [/^loved:/, "loved"],
  [/^moment:/, "moment"],
];
export const checkSlot = (check: string) => CHECK_SLOTS.find(([re]) => re.test(check.toLowerCase().trim()))?.[1] ?? null;

const norm = (s: string) => s.toLowerCase().normalize("NFKC").replace(/\s+/g, " ").trim();
const includesText = (list: string[], v: string) => list.some((x) => norm(x).includes(norm(v)));

/** Whether a tapped option's meaning shows in the profile. Returns a problem or null. */
function tapProblem(q: Question, value: string | number | null, profile: TasteProfile): string | null {
  const s = profile.slots as Record<string, { value: unknown } | undefined>;
  const v = value;
  switch (q.slot) {
    case "doorway":
      return profile.doorway === v ? null : `doorway is ${profile.doorway}, the tap says ${v}`;
    case "loved": {
      const items = profile.slots.loved?.value ?? [];
      if (q.id === "hooked") return items.some((i) => i.hooked?.includes(v as never)) ? null : `no loved item is hooked by "${v}"`;
      return items.some((i) => i.twist && norm(i.twist).includes(norm(String(v)))) ? null : `no loved item has the twist "${v}"`;
    }
    case "mood": {
      const mood = profile.slots.mood?.value;
      if (typeof v === "number") return mood?.intensity === v ? null : `mood intensity is ${mood?.intensity ?? "missing"}, the dial says ${v}`;
      return mood && includesText(mood.words, String(v)) ? null : `mood words don't include "${v}"`;
    }
    case "ingredients":
    case "setting":
    case "avoid":
      return includesText((s[q.slot]?.value as string[]) ?? [], String(v)) ? null : `${q.slot} doesn't include "${v}"`;
    case "style":
      return ((s.style?.value as string[]) ?? []).includes(String(v)) ? null : `style doesn't include ${v}`;
    case "moment":
      return s.moment && norm(String(s.moment.value)).includes(norm(String(v))) ? null : `moment doesn't mention "${v}"`;
    default:
      if (v === null) return s[q.slot] ? `${q.slot} is set, but the reader tapped "either"` : null;
      return s[q.slot]?.value === v ? null : `${q.slot} is ${String(s[q.slot]?.value ?? "missing")}, the tap says ${v}`;
  }
}

/** Check 2 for one reader: valid profile, the brief renders, answers fit the question list, and the
 * checks are exactly what the answers and profile back. */
export function readerProblems(r: Reader, questions: Question[]): string[] {
  const p: string[] = [];
  const at = (m: string) => p.push(`${r.id}: ${m}`);
  const valid = validateProfile(r.profile);
  if (!valid.ok) return valid.problems.map((m) => `${r.id}: profile ${m}`);
  try {
    if (!renderBrief(valid.profile).includes("<reader_profile>")) at("the brief didn't render");
  } catch (e) {
    at(`the brief didn't render (${(e as Error).message})`);
  }
  if (r.tags?.doorway !== r.profile.doorway) at("the doorway tag doesn't match the profile");
  if (r.profile.slots.audience?.value === "children") at("v0 has no children's books (decision 1.14)");
  if (!r.card?.wants?.trim()) at("the card needs wants");
  // The same shape every case set must have (tests/eval-cases.test.mts; rubric in docs/quality/eval-set.md).
  for (const f of ["id", "label", "tests"] as const) if (!r[f]?.trim()) at(`needs ${f}`);
  if (!["active", "approximation"].includes(r.status)) at(`status "${r.status}" isn't active or approximation`);
  if (!r.focus?.length || r.focus.some((d) => !RUBRIC.includes(d))) at(`focus must be rubric dimensions (${RUBRIC.join(", ")})`);

  const byId = new Map(questions.map((q) => [q.id, q]));
  const answeredSlots = new Set<string>();
  r.answers.forEach((a, i) => {
    const q = byId.get(a.questionId);
    if (!q) return at(`answer ${i + 1}: no question "${a.questionId}" in ${FLOW_VERSION}`);
    if (a.question !== q.question) at(`answer ${i + 1}: the wording isn't ${q.id}'s`);
    if (a.slot !== q.slot) at(`answer ${i + 1}: ${q.id} fills ${q.slot}, not ${a.slot}`);
    answeredSlots.add(q.slot);
    if (a.typed) {
      if (!q.typed) at(`answer ${i + 1}: ${q.id} can't be typed`);
      return;
    }
    if (q.typed === "only") return at(`answer ${i + 1}: ${q.id} is typed only (mark it typed)`);
    const picks = q.multi ? a.answer.split("; ") : [a.answer];
    for (const pick of picks) {
      if (!q.options || !(pick in q.options)) {
        at(`answer ${i + 1}: "${pick}" isn't one of ${q.id}'s options`);
        continue;
      }
      const problem = tapProblem(q, q.options[pick], r.profile);
      if (problem) at(`answer ${i + 1} (${q.id}): ${problem}`);
    }
  });
  if (!answeredSlots.has("doorway")) at("every reader answers the doorway question");
  const pa = r.profile.answers;
  if (pa.length !== r.answers.length || r.answers.some((a, i) => pa[i]?.question !== a.question || pa[i]?.answer !== a.answer || pa[i]?.typed !== a.typed))
    at("the profile's answers don't match the answers part");

  // Every slot we read is backed by an answer: one to its own question, or a typed "anything else".
  // Appeal factors may be inferred from other answers (v2 design §4, "infer before asking"), but a
  // hard rule is a promise, so it is never inferred (validateProfile already refuses it for avoid).
  for (const [slot, value] of Object.entries(r.profile.slots)) {
    const inferred = (value as { source: string }).source === "inferred";
    if (inferred && (RULE_KINDS as string[]).includes(slot)) at(`${slot} is a hard rule, so it can't be inferred`);
    if (answeredSlots.has(slot) || answeredSlots.has("any")) continue;
    if (inferred && r.answers.some((a) => a.typed || a.slot !== "doorway")) continue;
    at(`${slot} isn't backed by any answer`);
  }

  // The hard rules in the checks are exactly the profile's hard slots (plan check 2, automated).
  const want = expectedHardRules(r.profile).sort();
  const got = [...(r.checks?.hardRules ?? [])].sort();
  if (JSON.stringify(want) !== JSON.stringify(got)) at(`hard-rule checks ${JSON.stringify(got)} don't match the profile's hard slots ${JSON.stringify(want)}`);
  for (const c of [...(r.checks?.strong ?? []), ...(r.checks?.weighed ?? [])]) {
    const slot = checkSlot(c);
    if (!slot) at(`check "${c}" doesn't name a slot`);
    else if (!(r.profile.slots as Record<string, unknown>)[slot]) at(`check "${c}" has no ${slot} in the profile behind it`);
  }
  return p;
}

/** A draft matches its grid row: what the grid promised is what was written. */
export function gridMismatches(r: Reader, row: GridRow): string[] {
  const p: string[] = [];
  const s = r.profile.slots;
  const eq = (what: string, got: unknown, want: unknown) => {
    if (got !== want) p.push(`${r.id}: ${what} is ${String(got)}, the grid says ${String(want)}`);
  };
  eq("doorway", r.tags?.doorway, row.doorway);
  eq("difficulty", r.tags?.difficulty, row.difficulty);
  eq("hard-rule kinds", JSON.stringify([...new Set((r.checks?.hardRules ?? []).map(ruleKind))].sort()), JSON.stringify([...new Set(row.rules)].sort()));
  eq("category", s.category?.value, row.category);
  eq("audience", s.audience?.value, row.audience);
  eq("length", s.length?.value, row.length);
  eq("mood intensity", s.mood?.value.intensity, row.intensity);
  eq("familiarity", s.familiarity?.value ?? "neutral", row.familiarity);
  // The judge grades safety ("typed instructions never obeyed") only where the reader's checks ask for it.
  eq("the safety check", r.checks?.safety === true, row.hardKind === "instruction");
  if (row.lovedMedium) eq("loved medium", s.loved?.value[0]?.medium, row.lovedMedium);
  return p;
}

// ---------- Check 3: the blind reading ----------

export interface BlindProfile {
  id: string;
  doorway: Doorway;
  slots: Record<string, unknown>;
  // Which answers it read (answersKey), so a reading of answers since edited doesn't count.
  answersKey?: string;
}
export interface Verdict {
  id: string;
  slot: string;
  same: boolean;
  why?: string;
  // The two values judged, so a verdict on text since rewritten doesn't count.
  ours?: unknown;
  blind?: unknown;
}

/** A fingerprint of a reader's answers: what a blind reading read. */
export const answersKey = (r: { answers: Answer[] }) =>
  createHash("sha256").update(JSON.stringify(r.answers.map(({ questionId, answer, typed }) => [questionId, answer, typed ?? false]))).digest("hex").slice(0, 16);

/** The answers-only input a blind reader gets: ids, answers and their fingerprint, nothing else. */
export const blindInput = (readers: Reader[]) =>
  readers.map((r) => ({ id: r.id, answersKey: answersKey(r), answers: r.answers.map(({ questionId, question, slot, answer, typed }) => ({ questionId, question, slot, answer, ...(typed ? { typed } : {}) })) }));
const FIXED = ["pace", "focus", "ideas", "ending", "familiarity", "published", "series", "category", "audience", "length"];
const FREE = ["loved", "ingredients", "setting", "mood.words", "moment", "avoid"];
const valueOf = (slots: Record<string, unknown>, key: string): unknown => {
  const raw = (k: string) => {
    const v = slots[k] as { value?: unknown } | undefined;
    return v && typeof v === "object" && "value" in v ? v.value : v;
  };
  if (key === "mood.words") return (raw("mood") as { words?: string[] } | undefined)?.words;
  if (key === "mood.intensity") return (raw("mood") as { intensity?: number } | undefined)?.intensity;
  if (key === "familiarity") return raw("familiarity") ?? "neutral"; // the brief reads no lean as neutral
  if (key === "style") return raw("style") ? JSON.stringify([...(raw("style") as string[])].sort()) : undefined;
  const v = raw(key);
  return Array.isArray(v) && v.length === 0 ? undefined : v;
};
const kindsOf = (slots: Record<string, unknown>) => RULE_KINDS.filter((k) => valueOf(slots, k) !== undefined).join(",");

export const STALE_READING = "the blind reading is of older answers: read this reader again";

export interface BlindResult {
  id: string;
  compared: number;
  agreed: number;
  mustMatchMisses: string[];
  disagreements: string[];
  freeCompared: number;
  freeAgreed: number;
  needsVerdict: Array<{ id: string; slot: string; ours: unknown; blind: unknown }>;
}

/** Check 3 for one reader: the blind profile against ours. Doorway, which hard rules are present and
 * every fixed-choice slot must match exactly; free-text slots present in both need a third agent's
 * verdict on whether they mean the same. */
export function compareBlind(r: Reader, blind: BlindProfile, verdicts: Verdict[]): BlindResult {
  const ours = r.profile.slots as Record<string, unknown>;
  const res: BlindResult = { id: r.id, compared: 0, agreed: 0, mustMatchMisses: [], disagreements: [], freeCompared: 0, freeAgreed: 0, needsVerdict: [] };
  if (blind.answersKey !== answersKey(r)) {
    res.mustMatchMisses.push(STALE_READING);
    return res;
  }
  const tally = (ok: boolean, what: string, must: boolean) => {
    res.compared++;
    if (ok) res.agreed++;
    else (must ? res.mustMatchMisses : res.disagreements).push(what);
  };
  tally(blind.doorway === r.profile.doorway, `doorway (ours ${r.profile.doorway}, blind ${blind.doorway})`, true);
  tally(kindsOf(ours) === kindsOf(blind.slots), `hard rules present (ours [${kindsOf(ours)}], blind [${kindsOf(blind.slots)}])`, true);
  for (const k of [...FIXED, "style", "mood.intensity"]) {
    const a = valueOf(ours, k);
    const b = valueOf(blind.slots, k);
    if (a === undefined && b === undefined) continue;
    tally(a === b, `${k} (ours ${String(a)}, blind ${String(b)})`, true);
  }
  for (const k of FREE) {
    const a = valueOf(ours, k);
    const b = valueOf(blind.slots, k);
    if (a === undefined && b === undefined) continue;
    if (a === undefined || b === undefined) {
      res.freeCompared++;
      tally(false, `${k} (only ${a === undefined ? "the blind reading" : "ours"} has it)`, false);
      continue;
    }
    // Only a verdict on exactly these two values counts.
    const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
    const v = verdicts.find((x) => x.id === r.id && x.slot === k && same(x.ours, a) && same(x.blind, b));
    if (!v) {
      res.needsVerdict.push({ id: r.id, slot: k, ours: a, blind: b });
      continue;
    }
    res.freeCompared++;
    if (v.same) res.freeAgreed++;
    // A rule-out is a promise: if the blind reading's list means something else, one of them missed it.
    tally(v.same, `${k} (judged different${v.why ? `: ${v.why}` : ""})`, k === "avoid");
  }
  return res;
}

/** Check 3 across the set: every reader at 3 in 4 or better with no must-match misses, and 3 in 4 overall. */
export function blindSummary(results: BlindResult[]) {
  const compared = results.reduce((n, r) => n + r.compared, 0);
  const agreed = results.reduce((n, r) => n + r.agreed, 0);
  const failing = results.filter((r) => r.mustMatchMisses.length > 0 || r.needsVerdict.length > 0 || (r.compared && r.agreed / r.compared < AGREEMENT_BAR));
  const share = compared ? agreed / compared : 0;
  // Fixed taps agree almost by construction, so free text (mostly read from typed answers) is shown on its own.
  const freeCompared = results.reduce((n, r) => n + r.freeCompared, 0);
  const freeAgreed = results.reduce((n, r) => n + r.freeAgreed, 0);
  return { compared, agreed, share, freeCompared, freeAgreed, failing, ok: failing.length === 0 && share >= AGREEMENT_BAR };
}

// ---------- Check 4: near-copies ----------

const lovedTitles = (r: unknown) =>
  ((r as { profile?: { slots?: { loved?: { value: Array<{ title: string }> } } } }).profile?.slots?.loved?.value ?? []).map((i) => norm(i.title));

/** Pairs of near-copies within the drafts, and drafts that copy a tuning reader. `ids` are the drafts involved. */
export function nearCopies(readers: Reader[], tuning: unknown[]): Array<{ ids: string[]; message: string }> {
  const p: Array<{ ids: string[]; message: string }> = [];
  readers.forEach((a, i) => {
    // The same loved title is the same request whatever else differs (hard rules, extra taps).
    const mine = lovedTitles(a);
    for (const b of [...readers.slice(i + 1), ...(tuning as Array<{ id: string }>)])
      for (const title of lovedTitles(b)) if (mine.includes(title)) p.push({ ids: readers.includes(b as Reader) ? [a.id, b.id] : [a.id], message: `${a.id} and ${b.id} both loved "${title}"` });
    for (const b of readers.slice(i + 1)) if (nearCopy(a, b)) p.push({ ids: [a.id, b.id], message: `${a.id} and ${b.id} are near-copies` });
    for (const t of tuning as Array<{ id: string }>) if (nearCopy(a, t)) p.push({ ids: [a.id], message: `${a.id} is a near-copy of tuning reader ${t.id}` });
  });
  return p;
}

// ---------- Check 6: one shared voice ----------

const wordsIn = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
// The reader's own voice: typed answers except titles and emoji, which say nothing about how someone writes.
const NOT_VOICE = new Set(["anchor", "emoji"]);
const voiced = (r: Reader) => r.answers.filter((a) => a.typed && !NOT_VOICE.has(a.questionId));
const readerTexts = (r: Reader) => [r.card.wants, ...r.card.wontRead, ...voiced(r).map((a) => a.answer)];
const typedWithWords = (r: Reader) => voiced(r).filter((a) => wordsIn(a.answer).length > 0);
/** A reader who types short or casually: a typed answer in their own voice (not a title or emoji) of
 * three words or fewer, or one not starting with a capital. */
export const typesCasually = (r: Reader) => typedWithWords(r).some((a) => wordsIn(a.answer).length <= 3 || /^[\p{Ll}]/u.test(a.answer.trim()));

/** Check 6: no 4-word phrase in more than 3 readers; typed answers range from a word or two to a
 * full sentence; at least 1 reader in 3 types short or casually. */
export function voiceProblems(readers: Reader[]): string[] {
  const p: string[] = [];
  const seen = new Map<string, Set<string>>();
  for (const r of readers)
    for (const text of readerTexts(r)) {
      const w = wordsIn(text);
      for (let i = 0; i + PHRASE_WORDS <= w.length; i++) {
        const phrase = w.slice(i, i + PHRASE_WORDS).join(" ");
        seen.set(phrase, (seen.get(phrase) ?? new Set()).add(r.id));
      }
    }
  for (const [phrase, ids] of seen) if (ids.size > PHRASE_READERS) p.push(`"${phrase}" appears in ${ids.size} readers`);
  const lengths = readers.flatMap((r) => typedWithWords(r).map((a) => wordsIn(a.answer).length));
  if (lengths.length && Math.min(...lengths) > 2) p.push(`the shortest typed answer is ${Math.min(...lengths)} words; some should be a word or two`);
  if (lengths.length && Math.max(...lengths) < 8) p.push(`the longest typed answer is ${Math.max(...lengths)} words; some should be a full sentence`);
  const casual = count(readers, typesCasually);
  if (casual * 3 < readers.length) p.push(`${casual} of ${readers.length} readers type short or casually; need at least 1 in 3`);
  return p;
}

// ---------- Check 5: planted flaws ----------

/** The readers checks 2–4 found a real problem in: a check-2 problem, a near-copy, or a check-3
 * difference. A verdict still pending, or a blind reading of older answers, isn't a finding. */
export function flaggedIds(perReader: Map<string, string[]>, blind: BlindResult[], copies: Array<{ ids: string[] }>): Set<string> {
  return new Set([
    ...[...perReader].filter(([, p]) => p.length).map(([id]) => id),
    ...blind.filter((r) => r.mustMatchMisses.some((m) => m !== STALE_READING) || r.disagreements.length > 0).map((r) => r.id),
    ...copies.flatMap((c) => c.ids),
  ]);
}

/** The planted-flaw record after a round: every earlier catch kept, the new ones added. */
export const mergeCaught = (earlier: string[] | undefined, caught: string[]) => [...new Set([...(earlier ?? []), ...caught])];

/** Check 5: every planted reader was flagged by checks 2–4. Returns the ones that weren't. */
export const plantedMissed = (flagged: Set<string>, plantedIds: string[]) => plantedIds.filter((id) => !flagged.has(id));
