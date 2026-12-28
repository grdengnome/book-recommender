// Builds the owner's two review pages for the tag trial: the answer key (he tags his own books
// before the AI does) and the blind review (he marks whether each mood fits a description). In the
// blind review each book's words are the main model's ("ai"), the cheaper model's ("cheap") and one
// planted wrong word, shuffled and unlabelled; who said what goes in a separate file the page never
// contains. ("hardcover" is only in the first page's file: its words left the page on Dec 27, 2026.)
import { familyOf, tagsFor, TRAIT_NAMES, VOCABULARY } from "@/lib/tags/vocabulary";
import { createHash } from "node:crypto";
import { usableSubjects } from "@/lib/tags/tagBook";
import type { RunFile } from "./files";
import { rng, shuffle, type SampleBook } from "./pick";

export const WARM_UPS = 3;
// Wrong words offered per book for a separate model to check (make-sheet.mts).
const CANDIDATES = 6;
// "filler" is a new word that does fit, added on a retake so a new word isn't always the wrong one.
export type Source = "ai" | "cheap" | "hardcover" | "planted" | "filler";
export interface Extras { planted?: string; filler?: string }
export interface SheetKey { sheet: string; run: string; instructions: string; model: string; cheap?: { run: string; model: string }; books: Array<{ n: number; id: string; warmUp: boolean; band: string; sources: Record<string, Source[]> }> }
export interface SheetPage {
  sheet: string;
  kind: "review" | "key";
  books: Array<{ n: number; warmUp?: boolean; title?: string; author?: string; text?: string; subjects?: string[]; words?: Array<{ tag: string; means: string }> }>;
  families?: Array<{ name: string; moods: Array<{ tag: string; means: string }> }>;
  traits?: Array<{ name: string; label: string; options: Array<{ value: string; means: string }> }>;
}

const means = (tag: string) => VOCABULARY.moods.find((m) => m.tag === tag)!.means;
// Hardcover's mood words in our vocabulary; words we have no match for ("challenging") are left out.
export const hardcoverMoods = (b: Pick<SampleBook, "moods">) =>
  [...new Set(b.moods.flatMap((m) => tagsFor(m)).filter((t) => t.trait === "mood").map((t) => t.tag))];

const tagsOf = (r: RunFile, b: SampleBook) => {
  const tags = r.books.find((x) => x.id === String(b.id))?.tags;
  if (!tags) throw new Error(`Run "${r.name}" has no tags for "${b.title}": finish the run first`);
  return tags.moods.map((m) => m.tag);
};

// Candidate wrong words for each book, in a drawn order: from families that no model and no
// Hardcover label gave it, borrowed first from what the models said about the other books, so they look like the
// rest. On a retake, `seen` holds the words from the first page: those no model gave come first,
// because every model word is already familiar, so a new word would stand out as the wrong one.
// `fitting` holds new words from the models' own families, to draw a filler from.
export function extraWords(books: SampleBook[], runs: RunFile[], seed: number, seen?: Record<string, string[]>): Record<string, { wrong: string[]; fitting: string[] }> {
  const random = rng(seed);
  const said = books.flatMap((b) => runs.flatMap((r) => tagsOf(r, b)));
  return Object.fromEntries(books.map((b) => {
    const given = runs.flatMap((r) => tagsOf(r, b));
    const [models, near] = [new Set(given.map(familyOf)), new Set([...given, ...hardcoverMoods(b)].map(familyOf))];
    const old = seen?.[String(b.id)] ?? [];
    const familiar = shuffle(old.filter((t) => !models.has(familyOf(t))), random);
    const far = shuffle([...said, ...VOCABULARY.moods.map((m) => m.tag)].filter((t) => !near.has(familyOf(t)) && !old.includes(t)), random);
    const fitting = seen ? shuffle(VOCABULARY.moods.map((m) => m.tag).filter((t) => near.has(familyOf(t)) && !given.includes(t) && !old.includes(t)), random).slice(0, CANDIDATES + 2) : [];
    return [String(b.id), { wrong: [...new Set([...familiar, ...far])].slice(0, CANDIDATES), fitting }];
  }));
}

// `extras` holds each real book's checked wrong word, and its filler if it needs one.
// The page's ID is a fingerprint of its content, so saved answers can only ever go with the page
// they were given on.
export function buildReview(name: string, sample: SampleBook[], run: RunFile, warmUpRun: RunFile, split: "review" | "sealed", seed: number, extras: Record<string, Extras>, cheap?: RunFile): { page: SheetPage; key: SheetKey } {
  const random = rng(seed);
  for (const r of cheap ? [run, cheap] : [run]) {
    const unfinished = r.books.filter((b) => b.error).length;
    if (unfinished) throw new Error(`Run "${r.name}" has ${unfinished} books that failed: run it again before making the page`);
  }
  if (cheap && (cheap.instructions !== run.instructions || cheap.which !== run.which || cheap.names !== run.names || cheap.model === run.model)) throw new Error(`Run "${cheap.name}" isn't the same test as "${run.name}" on another model, so comparing them would mean nothing`);
  const warm = shuffle(sample.filter((b) => b.split === "practice" && b.description.length < 900), random).slice(0, WARM_UPS);
  const real = shuffle(sample.filter((b) => b.split === split), random);
  // Warm-ups don't count, so their wrong words aren't checked.
  const warmExtras = extraWords(warm, [warmUpRun], seed);
  const page: SheetPage = { sheet: name, kind: "review", books: [] };
  const key: SheetKey = { sheet: name, run: run.name, instructions: run.instructions, model: run.model, ...(cheap ? { cheap: { run: cheap.name, model: cheap.model } } : {}), books: [] };
  for (const [i, b] of [...warm, ...real].entries()) {
    const warmUp = i < warm.length;
    const sources: Record<string, Source[]> = {};
    const add = (tag: string, s: Source) => (sources[tag] ??= []).push(s);
    for (const t of tagsOf(warmUp ? warmUpRun : run, b)) add(t, "ai");
    if (cheap && !warmUp) for (const t of tagsOf(cheap, b)) add(t, "cheap");
    const { planted, filler }: Extras = warmUp ? { planted: warmExtras[String(b.id)].wrong[0] } : extras[String(b.id)] ?? {};
    for (const [t, s] of [[planted, "planted"], [filler, "filler"]] as const) {
      if (t && sources[t]) throw new Error("An added word is already on the page");
      if (t) add(t, s);
    }
    page.books.push({ n: i + 1, warmUp, text: b.description, subjects: usableSubjects(b.subjects), words: shuffle(Object.keys(sources), random).map((tag) => ({ tag, means: means(tag) })) });
    key.books.push({ n: i + 1, id: String(b.id), warmUp, band: b.band, sources });
  }
  page.sheet = key.sheet = `${name}-${createHash("sha256").update(JSON.stringify([page.books, key])).digest("hex").slice(0, 10)}`;
  return { page, key };
}

const TRAIT_LABELS = { pace: "Pace", focus: "People or plot", style: "Writing style", ideas: "Think or escape", ending: "Ending" };
export function buildAnswerKey(sheet: string, books: Array<{ title: string; author: string }>): SheetPage {
  return {
    sheet, kind: "key",
    books: books.map((b, i) => ({ n: i + 1, title: b.title, author: b.author })),
    families: VOCABULARY.families.map((name) => ({ name, moods: VOCABULARY.moods.filter((m) => m.family === name).map(({ tag, means }) => ({ tag, means })) })),
    traits: TRAIT_NAMES.map((name) => ({ name, label: TRAIT_LABELS[name], options: Object.entries(VOCABULARY.traits[name]).map(([value, m]) => ({ value, means: m })) })),
  };
}

// The page's data goes in a script tag, so "<" is escaped: a description can't close it.
export const renderPage = (template: string, page: SheetPage) => {
  if (!template.includes("__SHEET_DATA__")) throw new Error("the page template lost its data slot");
  return template.replace("__SHEET_DATA__", () => JSON.stringify(page).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " "));
};
