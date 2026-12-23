// Collects the tag trial's 80 book records (free: catalog lookups only, about 5 minutes).
// Hardcover gives the draw, descriptions, genres, moods and reader counts; Open Library adds subjects.
//   node --no-warnings --env-file=.env.local --import ./tests/support/resolve.mts evals/tags/collect.mts
// Settings: WINDOWS (default 40), how many places in Hardcover's catalog to draw from per group.
// Writes evals/results/tags/sample.json (the records, not committed) and evals/tags/sample-v1.json
// (which books, committed). Refuses to replace a sample that exists: the sample is fixed once drawn.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hardcoverTags, type HardcoverBookRecord } from "@/lib/engine/sources/hardcover/findBook";
import { hcGraphql } from "@/lib/engine/sources/hardcover/preparePool";
import { hardcoverBook, lookupFacts } from "../judge/catalog";
import { SAMPLE_FILE, SAMPLE_LIST, writeFile } from "./files";
import { BANDS, isUsable, pickSample, rng, shuffle, type Band, type Candidate, type SampleBook } from "./pick";

const SEED = 20261222;
const WINDOW = 50;
const KEEP_PER_WINDOW = 8; // neighbours in the catalog are often one series or one import
const windows = Number(process.env.WINDOWS ?? 40);
if (!Number.isInteger(windows) || windows < 5 || windows > 200) throw new Error("WINDOWS must be a whole number from 5 to 200");
if (existsSync(SAMPLE_FILE)) throw new Error("The sample is already drawn (evals/results/tags/sample.json), and it stays fixed. Delete that file yourself only to start the whole trial again.");
if (!process.env.HARDCOVER_API_TOKEN) throw new Error("HARDCOVER_API_TOKEN is missing: is it in .env.local?");

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Hardcover allows about 60 requests a minute: one at a time, 1.1 seconds apart, three tries.
async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    await wait(1100);
    try {
      return await hcGraphql<T>(query, variables, AbortSignal.timeout(15_000));
    } catch (err) {
      if (attempt === 3) throw err;
      await wait(attempt * 10_000);
    }
  }
}

const FIELDS = "id title users_count pages release_year description contributions { author { name } } cached_tags";
const toCandidate = (b: HardcoverBookRecord): Candidate => ({
  id: b.id, title: b.title ?? "", author: b.contributions?.[0]?.author?.name ?? "", description: (b.description ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
  genres: hardcoverTags(b, "Genre"), moods: hardcoverTags(b, "Mood"), readers: b.users_count ?? 0,
});

// The owner's own books first: if one can't be found, that shows in seconds, not after the draw.
const here = path.dirname(fileURLToPath(import.meta.url));
const mine = (JSON.parse(readFileSync(path.join(here, "answer-key-books.json"), "utf8")) as { books: Array<{ title: string; author: string }> }).books;
const key: Array<Omit<SampleBook, "subjects">> = [];
const noDescription: string[] = [];
for (const b of mine) {
  const found = await hardcoverBook(b.title, b.author);
  const description = found?.description ? toCandidate(found).description : (await lookupFacts(b.title, b.author)).description;
  if (!found || !description) noDescription.push(b.title);
  else key.push({ ...toCandidate(found), title: b.title, author: b.author, description, split: "key", band: (found.users_count ?? 0) >= BANDS.known.min ? "known" : "lesser" });
}
if (noDescription.length) throw new Error(`No catalog description for: ${noDescription.join("; ")}. Nothing was saved. Send this line to Claude.`);

const random = rng(SEED);
const newest = (await gql<{ books: Array<{ id: number }> }>("query Newest { books(order_by: { id: desc }, limit: 1) { id } }", {})).books[0]?.id;
if (!newest) throw new Error("Hardcover returned no books");
const candidates: Candidate[] = [];
for (const band of ["known", "lesser"] as Band[]) {
  for (let w = 0; w < windows; w++) {
    const { books } = await gql<{ books: HardcoverBookRecord[] }>(
      `query Window($from: Int!, $min: Int!, $max: Int!, $n: Int!) { books(where: { id: { _gte: $from }, users_count: { _gte: $min, _lte: $max } }, order_by: { id: asc }, limit: $n) { ${FIELDS} } }`,
      { from: 1 + Math.floor(random() * newest), min: BANDS[band].min, max: BANDS[band].max, n: WINDOW },
    );
    candidates.push(...shuffle(books.map(toCandidate).filter(isUsable), random).slice(0, KEEP_PER_WINDOW));
    if ((w + 1) % 10 === 0) console.log(`${band === "known" ? "Well-known" : "Lesser-known"} books: ${w + 1} of ${windows} places read, ${candidates.length} usable so far`);
  }
}

// Hardcover often holds several records of one book, and a famous book's duplicate has only a handful
// of readers (findBook.ts). So each lesser-known book drawn is looked up by title: if its most-read
// record isn't lesser known, it leaves the pool and the draw runs again.
console.log("Checking the draw and reading subjects from Open Library (a few minutes)...");
const looked = new Map<number, Awaited<ReturnType<typeof lookupFacts>>>();
async function factsFor(b: { id: number; title: string; author: string }) {
  const known = looked.get(b.id);
  if (known) return known;
  const facts = await lookupFacts(b.title, b.author);
  looked.set(b.id, facts);
  return facts;
}
let left = candidates.filter((c) => !key.some((k) => k.id === c.id || k.title.toLowerCase() === c.title.toLowerCase()));
let drawn = pickSample(left, SEED);
let duplicates = 0;
for (;;) {
  const famous = new Set<number>();
  for (const b of drawn.books) if (b.band === "lesser" && ((await factsFor(b)).hardcoverReaders ?? 0) > BANDS.lesser.max) famous.add(b.id);
  if (!famous.size) break;
  duplicates += famous.size;
  left = left.filter((c) => !famous.has(c.id));
  drawn = pickSample(left, SEED);
}

let missed = 0;
const books: SampleBook[] = [];
for (const b of [...key, ...drawn.books]) {
  const facts = await factsFor(b);
  if (facts.status === "error") missed++;
  books.push({ ...b, subjects: facts.source === "openlibrary" ? facts.subjects : [] });
}
if (missed > 5) throw new Error(`Open Library didn't answer for ${missed} books, so nothing was saved. Try again in a few minutes.`);

writeFile(SAMPLE_FILE, JSON.stringify({ seed: SEED, windows, books }, null, 1));
writeFile(SAMPLE_LIST, `${JSON.stringify({ about: "The tag trial's sample (docs/quality/tag-vocabulary-plan.md), drawn once by collect.mts. Sealed books aren't tagged or read unless the first review fails. Descriptions stay out of the repo.", seed: SEED, windows, books: books.map(({ id, title, author, split, band }) => ({ id, title, author, split, band })) }, null, 1)}\n`);
console.log([...drawn.report, `With your 10: ${books.length} books; ${books.filter((b) => b.subjects.length).length} have subjects${missed ? `; ${missed} subject lookups failed` : ""}; ${duplicates} duplicates of famous books swapped out.`, "Saved. Nothing was spent."].join("\n"));
