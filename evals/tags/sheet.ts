// Builds the owner's two review pages for the tag trial: the answer key (he tags his own books
// before the AI does) and the blind review (he marks whether each mood fits a description). In the
// blind review each book's words are the main model's ("ai"), the cheaper model's ("cheap"),
// Hardcover's and one planted wrong word, shuffled and unlabelled; who said what goes in a separate file the page never contains.
import { familyOf, tagsFor, TRAIT_NAMES, VOCABULARY } from "@/lib/tags/vocabulary";
import { createHash } from "node:crypto";
import { usableSubjects } from "@/lib/tags/tagBook";
import type { RunFile } from "./files";
import { rng, shuffle, type SampleBook } from "./pick";

export const WARM_UPS = 3;
const HARDCOVER_WORDS = 3;
export type Source = "ai" | "cheap" | "hardcover" | "planted";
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

// The page's ID is a fingerprint of its content, so saved answers can only ever go with the page
// they were given on.
export function buildReview(name: string, sample: SampleBook[], run: RunFile, warmUpRun: RunFile, split: "review" | "sealed", seed: number, cheap?: RunFile): { page: SheetPage; key: SheetKey } {
  const random = rng(seed);
  for (const r of cheap ? [run, cheap] : [run]) {
    const unfinished = r.books.filter((b) => b.error).length;
    if (unfinished) throw new Error(`Run "${r.name}" has ${unfinished} books that failed: run it again before making the page`);
  }
  if (cheap && (cheap.instructions !== run.instructions || cheap.which !== run.which || cheap.names !== run.names || cheap.model === run.model)) throw new Error(`Run "${cheap.name}" isn't the same test as "${run.name}" on another model, so comparing them would mean nothing`);
  const tagsOf = (r: RunFile, b: SampleBook) => {
    const tags = r.books.find((x) => x.id === String(b.id))?.tags;
    if (!tags) throw new Error(`Run "${r.name}" has no tags for "${b.title}": finish the run first`);
    return tags.moods.map((m) => m.tag);
  };
  const warm = shuffle(sample.filter((b) => b.split === "practice" && b.description.length < 900), random).slice(0, WARM_UPS);
  const real = shuffle(sample.filter((b) => b.split === split), random);
  // Planted words are borrowed from what the AI said about other books, so they look like the rest.
  const said = real.flatMap((b) => [...tagsOf(run, b), ...(cheap ? tagsOf(cheap, b) : [])]);
  const page: SheetPage = { sheet: name, kind: "review", books: [] };
  const key: SheetKey = { sheet: name, run: run.name, instructions: run.instructions, model: run.model, ...(cheap ? { cheap: { run: cheap.name, model: cheap.model } } : {}), books: [] };
  for (const [i, b] of [...warm, ...real].entries()) {
    const warmUp = i < warm.length;
    const sources: Record<string, Source[]> = {};
    const add = (tag: string, s: Source) => (sources[tag] ??= []).push(s);
    for (const t of tagsOf(warmUp ? warmUpRun : run, b)) add(t, "ai");
    if (cheap && !warmUp) for (const t of tagsOf(cheap, b)) add(t, "cheap");
    const all = hardcoverMoods(b);
    for (const t of all.slice(0, HARDCOVER_WORDS)) add(t, "hardcover");
    // A wrong word comes from a family that neither model nor Hardcover gave this book.
    const near = new Set([...Object.keys(sources), ...all].map(familyOf));
    const wrong = shuffle([...said, ...VOCABULARY.moods.map((m) => m.tag)].filter((t) => !near.has(familyOf(t))), random)[0];
    if (wrong) add(wrong, "planted");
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
