// The shared tag vocabulary (decisions 6.19 and 6.31): the question flow and the book tags use the
// same words, so a reader's answer matches a book's tag with no translation step. The words are
// data (vocabulary.json); this file only reads them and turns a reader's word into its tag.
import data from "./vocabulary.json" with { type: "json" };

export type Strength = "hint" | "clear" | "strong";
export type TraitName = "pace" | "focus" | "style" | "ideas" | "ending";
export const TRAIT_NAMES: readonly TraitName[] = ["pace", "focus", "style", "ideas", "ending"];
export const CANT_TELL = "can't tell";

export interface MoodTag {
  tag: string;
  family: string;
  means: string;
  example: string;
  nearMiss: { tag: string; because: string };
}

// Where a reader's word points: usually a mood, sometimes another trait ("gripping" is about pace).
export interface TagRef {
  trait: "mood" | TraitName;
  tag: string;
}

export interface TagVocabulary {
  version: string;
  strengths: Strength[];
  // The question flow's intensity dial (1 a hint … 5 wreck me) to a book's strength.
  dial: Record<string, Strength>;
  families: string[];
  moods: MoodTag[];
  traits: Record<TraitName, Record<string, string>>;
  synonyms: Record<string, TagRef>;
}

export const VOCABULARY = data as unknown as TagVocabulary;

const byTag = new Map(VOCABULARY.moods.map((m) => [m.tag, m]));
export const isMood = (tag: string) => byTag.has(tag);
export const familyOf = (tag: string): string | undefined => byTag.get(tag)?.family;

const one = (word: string): TagRef | undefined =>
  byTag.has(word) ? { trait: "mood", tag: word } : Object.hasOwn(VOCABULARY.synonyms, word) ? VOCABULARY.synonyms[word] : undefined;

// A reader's word or short phrase as tags. A known phrase ("darkly funny") is one tag; otherwise each
// known word counts ("quietly spooky" is quiet and eerie). Empty when nothing is known: free text
// the tags can't express goes to search by meaning instead.
export function tagsFor(phrase: string): TagRef[] {
  const clean = phrase.toLowerCase().replace(/\s+/g, " ").trim();
  const whole = one(clean);
  if (whole) return [whole];
  const found = clean.split(" ").map(one).filter((t): t is TagRef => !!t);
  return found.filter((t, i) => found.findIndex((u) => u.trait === t.trait && u.tag === t.tag) === i);
}
