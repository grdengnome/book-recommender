// Collects the tag trial's 80 book records (free: catalog lookups only, about 5 minutes).
// Hardcover gives the draw, descriptions, genres, moods and reader counts; Open Library adds subjects.
//   node --no-warnings --env-file=.env.local --import ./tests/support/resolve.mts evals/tags/collect.mts
// Settings: WINDOWS (default 40), how many places in Hardcover's catalog to draw from per group.
// Writes evals/results/tags/sample.json (the records, not committed) and evals/tags/sample-v1.json
// (which books, committed). A sample that exists stays fixed, except for books listed in
// left-out.json: those are swapped for others of the same kind, and the rest are kept as they are.
import { existsSync } from "node:fs";
import { hardcoverTags, type HardcoverBookRecord } from "@/lib/engine/sources/hardcover/findBook";
import { hcGraphql } from "@/lib/engine/sources/hardcover/preparePool";
import { hardcoverBook, lookupFacts } from "../judge/catalog";
import mine from "./answer-key-books.json" with { type: "json" };
import leftOut from "./left-out.json" with { type: "json" };
import { loadSample, SAMPLE_FILE, SAMPLE_LIST, writeFile } from "./files";
import { BANDS, isUsable, pickSample, replaceBooks, rng, shuffle, type Band, type Candidate, type SampleBook } from "./pick";

const SEED = 20261222;
const WINDOW = 50;
const KEEP_PER_WINDOW = 8; // neighbours in the catalog are often one series or one import
const windows = Number(process.env.WINDOWS ?? 40);
if (!Number.isInteger(windows) || windows < 5 || windows > 200) throw new Error("WINDOWS must be a whole number from 5 to 200");
const barred = new Set(leftOut.books.map((b) => b.id));
const drawnBefore = existsSync(SAMPLE_FILE) ? loadSample() : undefined;
const toSwap = drawnBefore?.filter((b) => barred.has(b.id)) ?? [];
if (drawnBefore && !toSwap.length) throw new Error("The sample is already drawn (evals/results/tags/sample.json), and it stays fixed. Delete that file yourself only to start the whole trial again.");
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
const key: Array<Omit<SampleBook, "subjects">> = [];
const noDescription: string[] = [];
if (!drawnBefore) for (const b of mine.books) {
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
const kept: SampleBook[] = drawnBefore?.filter((b) => !barred.has(b.id)) ?? [];
// Nothing barred, and nothing by an author of the owner's own books: he may not have read those.
const keyAuthors = new Set(mine.books.map((b) => b.author.toLowerCase()));
let left = candidates.filter((c) => !barred.has(c.id) && !keyAuthors.has(c.author.toLowerCase()));
const draw = () => (drawnBefore ? { books: replaceBooks(kept, toSwap, left, SEED), report: [`Swapped ${toSwap.length} books and kept the other ${kept.length}`] } : pickSample(left, SEED));
let drawn = draw();
let duplicates = 0;
let unchecked = 0;
for (;;) {
  const famous = new Set<number>();
  unchecked = 0;
  for (const b of drawn.books) {
    if (b.band !== "lesser") continue;
    const facts = await factsFor(b);
    // A failed lookup isn't a clean one: say so instead of counting it as "not famous".
    if (facts.hardcoverError || facts.status === "error") unchecked++;
    if ((facts.hardcoverReaders ?? 0) > BANDS.lesser.max) famous.add(b.id);
  }
  if (!famous.size) break;
  duplicates += famous.size;
  left = left.filter((c) => !famous.has(c.id));
  drawn = draw();
}

let missed = 0;
const added: SampleBook[] = [];
for (const b of [...key, ...drawn.books]) {
  const facts = await factsFor(b);
  if (facts.status === "error") missed++;
  added.push({ ...b, subjects: facts.source === "openlibrary" ? facts.subjects : [] });
}
// A swapped-in book takes the old one's place, so the kept books don't move.
const books: SampleBook[] = drawnBefore ? drawnBefore.map((b) => (barred.has(b.id) ? added[toSwap.indexOf(b)] : b)) : added;
if (missed > 5) throw new Error(`Open Library didn't answer for ${missed} books, so nothing was saved. Try again in a few minutes.`);

writeFile(SAMPLE_FILE, JSON.stringify({ seed: SEED, windows, books }, null, 1));
writeFile(SAMPLE_LIST, `${JSON.stringify({ about: "The tag trial's sample (docs/quality/tag-vocabulary-plan.md), drawn once by collect.mts. Sealed books aren't tagged or read unless the first review fails. Descriptions stay out of the repo.", seed: SEED, windows, books: books.map(({ id, title, author, split, band }) => ({ id, title, author, split, band })) }, null, 1)}\n`);
console.log([...drawn.report, `With your 10: ${books.length} books; ${books.filter((b) => b.subjects.length).length} have subjects${missed ? `; ${missed} subject lookups failed` : ""}; ${duplicates} duplicates of famous books swapped out${unchecked ? `; ${unchecked} couldn't be checked for that` : ""}.`, "Saved. Nothing was spent."].join("\n"));
