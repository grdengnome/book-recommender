// Checks a taste profile that arrived over the network before the engine uses it. Anything the
// reader can influence is untrusted: every field is type-checked, unknown slots are refused (a
// typo shouldn't silently drop a reader's answer), text is length-capped (decision 10.5), and
// "avoid" can't be inferred. Lists of fixed choices can't be longer than their choices, and a
// choice given twice counts once (baseline review #4). Returns a cleaned copy when valid: every
// text has its invisible characters removed (readerText.ts) and repeated choices are dropped.
import { PROFILE_VERSION, type SlotKey, type TasteProfile } from "@/lib/contracts/tasteProfile";
import { SLOT_SETTINGS } from "./slots";
import { cleanReaderText, LEGACY_PARAGRAPH_CHARS } from "./readerText";

export const PROFILE_LIMITS = {
  textChars: 200,
  answerChars: 500,
  listItems: 6,
  loved: 3,
  setting: 2,
  answers: 20,
  extras: 10,
};

export type ProfileCheck = { ok: true; profile: TasteProfile } | { ok: false; problems: string[] };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const SOURCES = ["asked", "inferred", "typed"];
const CONFIDENCES = ["partial", "clear"];
const DOORWAYS = ["loved", "feeling", "ingredient", "moment", "surprise"];
const MEDIUMS = ["book", "show", "film", "comic", "game", "other"];
const HOOKS = ["people", "world", "twists", "writing", "feeling"];
const LENGTHS = ["quick", "short", "medium", "long"];

export function validateProfile(input: unknown): ProfileCheck {
  const problems: string[] = [];
  const text = (v: unknown, where: string, max = PROFILE_LIMITS.textChars): boolean => {
    // Measured after cleaning: Unicode normalization can lengthen some characters up to 3×.
    const c = typeof v === "string" ? cleanReaderText(v) : "";
    if (!c.trim()) return problems.push(`${where}: expected text`), false;
    if (c.length > max) return problems.push(`${where}: longer than ${max} characters`), false;
    return true;
  };
  const textList = (v: unknown, where: string, maxItems = PROFILE_LIMITS.listItems): void => {
    if (!Array.isArray(v) || v.length === 0) return void problems.push(`${where}: expected a non-empty list`);
    if (v.length > maxItems) problems.push(`${where}: more than ${maxItems} items`);
    v.forEach((item, i) => text(item, `${where}[${i}]`));
  };
  const oneOf = (v: unknown, options: string[], where: string): void => {
    if (typeof v !== "string" || !options.includes(v)) problems.push(`${where}: expected one of ${options.join(", ")}`);
  };
  // A list of fixed choices: at most one entry per choice (repeats are dropped later).
  const choiceList = (v: unknown, options: string[], where: string): void => {
    if (!Array.isArray(v)) return void problems.push(`${where}: expected a list`);
    if (v.length > options.length) return void problems.push(`${where}: more than ${options.length} items`);
    v.forEach((item, i) => oneOf(item, options, `${where}[${i}]`));
  };

  if (!isRec(input)) return { ok: false, problems: ["profile: expected an object"] };
  if (input.version !== PROFILE_VERSION) problems.push(`version: expected ${PROFILE_VERSION}`);
  if (input.doorway !== undefined) oneOf(input.doorway, DOORWAYS, "doorway");

  const slots = input.slots;
  if (!isRec(slots)) {
    problems.push("slots: expected an object");
  } else {
    for (const [key, slot] of Object.entries(slots)) {
      const where = `slots.${key}`;
      const setting = SLOT_SETTINGS[key as SlotKey];
      if (!setting) {
        problems.push(`${where}: unknown slot`);
        continue;
      }
      if (!isRec(slot)) {
        problems.push(`${where}: expected { value, source, confidence }`);
        continue;
      }
      oneOf(slot.source, SOURCES, `${where}.source`);
      oneOf(slot.confidence, CONFIDENCES, `${where}.confidence`);
      if (key === "avoid" && slot.source === "inferred") problems.push(`${where}: avoid can't be inferred; only the reader can rule something out`);
      const value = slot.value;
      switch (key as SlotKey) {
        case "loved":
          if (!Array.isArray(value) || value.length === 0) problems.push(`${where}.value: expected a non-empty list`);
          else {
            if (value.length > PROFILE_LIMITS.loved) problems.push(`${where}.value: more than ${PROFILE_LIMITS.loved} items`);
            value.forEach((item, i) => {
              const w = `${where}.value[${i}]`;
              if (!isRec(item)) return void problems.push(`${w}: expected an object`);
              text(item.title, `${w}.title`);
              if (item.creator !== undefined) text(item.creator, `${w}.creator`);
              oneOf(item.medium, MEDIUMS, `${w}.medium`);
              if (item.hooked !== undefined) choiceList(item.hooked, HOOKS, `${w}.hooked`);
              if (item.twist !== undefined) text(item.twist, `${w}.twist`);
            });
          }
          break;
        case "mood":
          if (!isRec(value)) problems.push(`${where}.value: expected { words, intensity }`);
          else {
            textList(value.words, `${where}.value.words`);
            if (value.intensity !== undefined && ![1, 2, 3, 4, 5].includes(value.intensity as number)) problems.push(`${where}.value.intensity: expected 1 to 5`);
          }
          break;
        case "ingredients":
        case "avoid":
          textList(value, `${where}.value`);
          break;
        case "setting":
          textList(value, `${where}.value`, PROFILE_LIMITS.setting);
          break;
        case "style":
          if (!Array.isArray(value) || value.length === 0) problems.push(`${where}.value: expected a non-empty list`);
          else choiceList(value, Object.keys(setting.values!), `${where}.value`);
          break;
        case "moment":
          text(value, `${where}.value`);
          break;
        case "length":
          oneOf(value, LENGTHS, `${where}.value`);
          break;
        default:
          oneOf(value, Object.keys(setting.values ?? {}), `${where}.value`);
      }
    }
  }

  if (!Array.isArray(input.answers)) problems.push("answers: expected a list");
  else {
    if (input.answers.length > PROFILE_LIMITS.answers) problems.push(`answers: more than ${PROFILE_LIMITS.answers}`);
    input.answers.forEach((a, i) => {
      if (!isRec(a)) return void problems.push(`answers[${i}]: expected { question, answer }`);
      text(a.question, `answers[${i}].question`);
      text(a.answer, `answers[${i}].answer`, PROFILE_LIMITS.answerChars);
      if (a.typed !== undefined && typeof a.typed !== "boolean") problems.push(`answers[${i}].typed: expected true or false`);
    });
  }
  if (!Array.isArray(input.extras)) problems.push("extras: expected a list");
  else {
    if (input.extras.length > PROFILE_LIMITS.extras) problems.push(`extras: more than ${PROFILE_LIMITS.extras}`);
    input.extras.forEach((e, i) => text(e, `extras[${i}]`));
  }

  return problems.length ? { ok: false, problems } : { ok: true, profile: cleaned(input as unknown as TasteProfile) };
}

// The valid profile as the engine uses it: a copy, so the caller's object is never changed.
function cleaned(profile: TasteProfile): TasteProfile {
  const copy = cleanStrings(profile) as TasteProfile;
  const unique = <T>(items: T[]) => [...new Set(items)];
  for (const item of copy.slots.loved?.value ?? []) if (item.hooked) item.hooked = unique(item.hooked);
  if (copy.slots.style) copy.slots.style.value = unique(copy.slots.style.value);
  return copy;
}

function cleanStrings(v: unknown): unknown {
  if (typeof v === "string") return cleanReaderText(v);
  if (Array.isArray(v)) return v.map(cleanStrings);
  if (isRec(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cleanStrings(x)]));
  return v;
}

// The legacy paragraph (spec §4b): text, at most LEGACY_PARAGRAPH_CHARS long (baseline review
// #3). Returns the cleaned text, or the problem.
export function validateParagraph(input: unknown): { ok: true; text: string } | { ok: false; problem: string } {
  if (typeof input !== "string") return { ok: false, problem: "tasteDescription: expected text" };
  // Measured after cleaning: Unicode normalization can lengthen some characters up to 3×.
  const text = cleanReaderText(input).trim();
  if (!text) return { ok: false, problem: "tasteDescription: expected text" };
  if (text.length > LEGACY_PARAGRAPH_CHARS) return { ok: false, problem: `tasteDescription: longer than ${LEGACY_PARAGRAPH_CHARS} characters` };
  return { ok: true, text };
}
