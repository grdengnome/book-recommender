// The owner's marks as a reusable answer sheet (decision 6.31). Once he has marked a word on a book,
// any later model that gives that book the same word is scored for free; only new words need marking.
// A mark holds for exactly what he saw: if the description, the subjects or the word's meaning
// changes, it no longer counts. Pure code: no files, no model calls.
import { createHash } from "node:crypto";
import { usableSubjects } from "@/lib/tags/tagBook";
import { VOCABULARY } from "@/lib/tags/vocabulary";
import type { RunFile } from "./files";
import { rng, shuffle, type SampleBook } from "./pick";
import { countOf, isMark, markedWords, PLANTED_MARK, type Mark, type ReviewAnswers, type Tally } from "./report";
import type { SheetKey, SheetPage } from "./sheet";

const short = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 10);
const seenOf = (b: SampleBook) => short([b.description, usableSubjects(b.subjects)]);
const meansOf = (tag: string) => VOCABULARY.moods.find((m) => m.tag === tag)?.means;

export interface AnswerSheet {
  about: string;
  // By book ID. `seen` fingerprints the text he read; each mark carries its word's meaning.
  books: Record<string, { seen: string; marks: Record<string, { mark: Mark; meaning: string }> }>;
}
export const emptySheet = (): AnswerSheet => ({ about: "The owner's own blind marks on the tag trial's books (yes: the word fits), for scoring later models. Labels he made for testing, not a reader's data. Written by marks.mts; don't edit by hand.", books: {} });

const markFor = (sheet: AnswerSheet, b: SampleBook, tag: string): Mark | undefined => {
  const book = sheet.books[String(b.id)];
  const m = book?.seen === seenOf(b) && Object.hasOwn(book.marks, tag) ? book.marks[tag] : undefined;
  return m && m.meaning === short(meansOf(tag)) ? m.mark : undefined;
};

// Adds a finished page's marks. A word he was asked again keeps its first mark, which was the blind one.
export function addMarks(sheet: AnswerSheet, key: SheetKey, answers: ReviewAnswers, sample: SampleBook[]): AnswerSheet {
  const { rows, unmarked } = markedWords(key, answers);
  if (unmarked) throw new Error(`${unmarked} words are still to mark, so nothing was saved`);
  const out: AnswerSheet = structuredClone(sheet);
  for (const r of rows) {
    const id = key.books.find((b) => b.n === r.n)!.id;
    const b = sample.find((s) => String(s.id) === id);
    if (!b) throw new Error(`Book ${id} isn't in the sample`);
    if (markFor(out, b, r.tag)) continue;
    if (out.books[id]?.seen !== seenOf(b)) out.books[id] = { seen: seenOf(b), marks: {} };
    out.books[id].marks[r.tag] = { mark: r.mark, meaning: short(meansOf(r.tag)) };
  }
  return out;
}

export interface SheetScore { tally: Tally; books: number; perBook: number; unmarked: Array<{ id: string; tags: string[] }> }
// A run's words on every book he has marked. The score is only complete when nothing is unmarked.
export function scoreRun(sheet: AnswerSheet, run: RunFile, sample: SampleBook[]): SheetScore {
  const rows: Array<{ mark: Mark }> = [];
  const unmarked: SheetScore["unmarked"] = [];
  const books = sample.filter((b) => sheet.books[String(b.id)]?.seen === seenOf(b));
  let words = 0;
  for (const b of books) {
    const tags = run.books.find((r) => r.id === String(b.id))?.tags;
    if (!tags) throw new Error(`Run "${run.name}" has no tags for "${b.title}": finish the run first`);
    words += tags.moods.length;
    const fresh: string[] = [];
    for (const { tag } of tags.moods) { const mark = markFor(sheet, b, tag); if (mark) rows.push({ mark }); else fresh.push(tag); }
    if (fresh.length) unmarked.push({ id: String(b.id), tags: fresh });
  }
  return { tally: countOf(rows), books: books.length, perBook: books.length ? words / books.length : 0, unmarked };
}

export interface ExtraKey { sheet: string; run: string; books: Array<{ n: number; id: string; fresh: string[]; again: Record<string, Mark> }> }
// A short page for a new model's unmarked words. Each book also asks again about one word he said
// fits and one he said doesn't, unlabelled: so the new words aren't obvious, and it shows whether
// he's marking as strictly as the first time.
export function buildExtra(name: string, sheet: AnswerSheet, run: RunFile, sample: SampleBook[], seed: number): { page: SheetPage; key: ExtraKey } {
  const random = rng(seed);
  const page: SheetPage = { sheet: name, kind: "review", books: [] };
  const key: ExtraKey = { sheet: name, run: run.name, books: [] };
  for (const { id, tags } of shuffle(scoreRun(sheet, run, sample).unmarked, random)) {
    const b = sample.find((s) => String(s.id) === id)!;
    const known = Object.keys(sheet.books[id].marks).map((tag) => ({ tag, mark: markFor(sheet, b, tag) }));
    const again: Record<string, Mark> = {};
    for (const m of ["yes", "no"] as const) { const pick = shuffle(known.filter((k) => k.mark === m), random)[0]; if (pick) again[pick.tag] = m; }
    const n = page.books.length + 1;
    page.books.push({ n, text: b.description, subjects: usableSubjects(b.subjects), words: shuffle([...tags, ...Object.keys(again)], random).map((tag) => ({ tag, means: meansOf(tag)! })) });
    key.books.push({ n, id, fresh: tags, again });
  }
  page.sheet = key.sheet = `${name}-${short([page.books, key])}`;
  return { page, key };
}

// Adds an extra page's marks if he marked as strictly as before: of the words he'd turned away,
// at least 3 in 4 turned away again (the planted words' bar).
export function addExtra(sheet: AnswerSheet, key: ExtraKey, answers: ReviewAnswers, sample: SampleBook[]): { sheet: AnswerSheet; same: number; of: number } {
  if (answers.sheet !== key.sheet) throw new Error(`These answers are for "${answers.sheet}", not "${key.sheet}"`);
  const out: AnswerSheet = structuredClone(sheet);
  let [left, same, of, noAgain, noAsked] = [0, 0, 0, 0, 0];
  for (const kb of key.books) {
    const marks = answers.books[kb.n]?.marks ?? {};
    left += [...kb.fresh, ...Object.keys(kb.again)].filter((t) => !isMark(marks[t])).length;
    for (const [tag, before] of Object.entries(kb.again)) {
      if (marks[tag] === "unsure") continue;
      of++;
      if (marks[tag] === before) same++;
      if (before === "no") { noAsked++; if (marks[tag] === "no") noAgain++; }
    }
    const b = sample.find((s) => String(s.id) === kb.id);
    if (!b || out.books[kb.id]?.seen !== seenOf(b)) throw new Error(`Book ${kb.id} has changed since the page was made`);
    for (const tag of kb.fresh) if (isMark(marks[tag])) out.books[kb.id].marks[tag] = { mark: marks[tag], meaning: short(meansOf(tag)) };
  }
  if (left) throw new Error(`${left} words are still to mark, so nothing was saved`);
  if (noAsked && noAgain / noAsked < PLANTED_MARK) throw new Error(`Only ${noAgain} of ${noAsked} words turned away before were turned away again, so this page was marked more generously and nothing was saved. Take it again another day.`);
  return { sheet: out, same, of };
}
