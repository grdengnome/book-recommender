// How complete are real catalog records? Looks up the tag trial's 80 books (free: catalog lookups
// only, about 7 minutes), counts how often each fact the app will ask for is there, and saves every
// book into an in-memory copy of the database to see what it refuses. Prints counts, never titles:
// some of these books are kept unread for a later blind check.
//   node --no-warnings --env-file=.env.local --import ./tests/support/resolve.mts scripts/catalog-gaps.mts
// The raw records are kept in .local/catalog-gaps.json (never committed), so a rerun is instant.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { BookInput, EditionInput } from "@/lib/contracts/books";
import { bookPipelineStore } from "@/lib/books/store";
import { hardcoverTags, type HardcoverBookRecord } from "@/lib/engine/sources/hardcover/findBook";
import { hardcoverBook } from "../evals/judge/catalog";
import { authorsMatch, titlesMatch } from "@/lib/engine/sources/bookMatch";
import sample from "../evals/tags/sample-v1.json" with { type: "json" };
import { booksDb } from "../tests/support/db";

const RAW = ".local/catalog-gaps.json";
const OL = "https://openlibrary.org";
const UA = "book-recommender-index/0.1 (https://github.com/grdengnome/book-recommender)";

interface OlDoc { key: string; title: string; author_name?: string[]; author_key?: string[]; author_alternative_name?: string[]; first_publish_year?: number; edition_count?: number; cover_i?: number }
interface OlEdition { key: string; number_of_pages?: number; publishers?: string[]; publish_date?: string; languages?: Array<{ key: string }>; isbn_13?: string[]; physical_format?: string; series?: string[]; translated_from?: Array<{ key: string }> }
interface OlWork { description?: string | { value?: string }; subjects?: string[] }
interface Raw { doc?: OlDoc; work?: OlWork; editions?: OlEdition[]; hc?: HardcoverBookRecord; failed?: boolean }

if (!process.env.HARDCOVER_API_TOKEN) throw new Error("HARDCOVER_API_TOKEN is missing: is it in .env.local?");

// One request at a time, a second apart, as Open Library asks; three tries.
async function get<T>(url: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    await new Promise((r) => setTimeout(r, 1100 * attempt));
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (err) {
      if (attempt === 3) throw err;
    }
  }
}

async function lookUp(title: string, author: string): Promise<Raw> {
  try {
    const q = new URLSearchParams({ title: title.split(":")[0], author, limit: "10", fields: "key,title,author_name,author_key,author_alternative_name,first_publish_year,edition_count,cover_i" });
    const { docs = [] } = await get<{ docs?: OlDoc[] }>(`${OL}/search.json?${q}`);
    const doc = docs.find((d) => titlesMatch(d.title, title) && authorsMatch(author, [...(d.author_name ?? []), ...(d.author_alternative_name ?? [])]));
    const hc = await hardcoverBook(title, author);
    if (!doc) return { hc };
    return { doc, hc, work: await get<OlWork>(`${OL}${doc.key}.json`), editions: (await get<{ entries?: OlEdition[] }>(`${OL}${doc.key}/editions.json?limit=100`)).entries ?? [] };
  } catch {
    return { failed: true };
  }
}

function earlier(): Record<string, Raw> {
  let text: string;
  try {
    text = readFileSync(RAW, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {}; // the first run
    throw err;
  }
  return JSON.parse(text);
}

const saved = earlier();
for (const [i, b] of sample.books.entries()) {
  if (!saved[b.id] || saved[b.id].failed) saved[b.id] = await lookUp(b.title, b.author);
  if ((i + 1) % 10 === 0) {
    mkdirSync(".local", { recursive: true });
    writeFileSync(RAW, JSON.stringify(saved));
    console.log(`${i + 1} of ${sample.books.length} looked up`);
  }
}
const failed = Object.values(saved).filter((r) => r.failed).length;
if (failed) console.log(`${failed} lookups failed and aren't counted. Run this again to retry only those.`);

const last = (key: string) => key.split("/").pop()!;
const text = (d: OlWork["description"]) => (typeof d === "string" ? d : d?.value ?? "").trim();
const english = (e: OlEdition) => !!e.languages?.some((l) => l.key === "/languages/eng");
const year = (e: OlEdition) => Number(e.publish_date?.match(/\b(1[4-9]|20)\d\d\b/)?.[0]) || undefined;

// A first, simple merge, only to try the design. The real one is the pipeline's (index stage 4).
function toBook(r: Raw): BookInput | undefined {
  const { doc, hc } = r;
  const title = doc?.title ?? hc?.title;
  const authors = doc?.author_name?.length
    ? doc.author_name.map((name, i) => ({ name, source: "openlibrary" as const, externalId: doc.author_key?.[i] }))
    : (hc?.contributions ?? []).flatMap((c) => (c.author ? [{ name: c.author.name, source: "hardcover" as const }] : []));
  if (!title || !authors.length) return undefined;
  const from = doc ? ("openlibrary" as const) : ("hardcover" as const);
  const [olText, hcText] = [text(r.work?.description), (hc?.description ?? "").trim()];
  const editions = (r.editions ?? []).map((e): EditionInput & { english: boolean } => ({
    externalId: { source: "openlibrary", id: last(e.key) }, format: e.physical_format, pages: e.number_of_pages || undefined, publishedYear: year(e), publisher: e.publishers?.[0], language: e.languages?.[0] && last(e.languages[0].key), isbn13: e.isbn_13?.[0]?.replace(/-/g, ""), english: english(e),
  }));
  const best = editions.find((e) => e.english && e.pages) ?? editions.find((e) => e.pages) ?? editions[0];
  const firstYear = doc?.first_publish_year ?? hc?.release_year;
  const series = r.editions?.find((e) => e.series?.length)?.series?.[0];
  return {
    externalIds: [...(doc ? [{ source: "openlibrary" as const, id: last(doc.key) }] : []), ...(hc ? [{ source: "hardcover" as const, id: String(hc.id) }] : [])],
    status: olText || hcText ? "complete" : "thin",
    title: { value: title, source: from }, authors,
    ...(olText || hcText ? { description: olText ? { value: olText, source: "openlibrary" as const } : { value: hcText, source: "hardcover" as const } } : {}),
    ...(firstYear ? { firstPublishedYear: { value: firstYear, source: from } } : {}),
    ...(series ? { seriesName: { value: series, source: "openlibrary" as const } } : {}),
    ...(doc?.edition_count ? { editionCount: { value: doc.edition_count, source: "openlibrary" as const } } : {}),
    labels: [...(r.work?.subjects ?? []).map((name) => ({ kind: "subject" as const, name, source: "openlibrary" as const })), ...(hc ? (["Genre", "Mood"] as const).flatMap((k) => hardcoverTags(hc, k).map((name) => ({ kind: k === "Genre" ? ("genre" as const) : ("mood" as const), name, source: "hardcover" as const }))) : [])],
    editions: editions.map(({ english: _, ...e }) => e),
    ...(best ? { defaultEdition: best.externalId } : {}),
    ...(doc?.cover_i ? { cover: { source: "openlibrary" as const, ref: String(doc.cover_i), url: `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`, terms: "display only, credit and link back" } } : {}),
  };
}

const looked = sample.books.map((b) => ({ band: b.band, r: saved[b.id] })).filter((x) => !x.r.failed);
const labelText = (r: Raw) => [...(r.work?.subjects ?? []), ...(r.hc ? hardcoverTags(r.hc, "Genre") : [])].join(" | ").toLowerCase();
const has: Array<[string, (r: Raw) => unknown]> = [
  ["Open Library record", (r) => r.doc], ["Hardcover record", (r) => r.hc], ["either", (r) => r.doc ?? r.hc],
  ["description (Open Library)", (r) => text(r.work?.description)], ["description (either)", (r) => text(r.work?.description) || r.hc?.description],
  ["page count, any edition (Open Library)", (r) => r.editions?.some((e) => e.number_of_pages)], ["page count, English edition", (r) => r.editions?.some((e) => english(e) && e.number_of_pages)], ["page count (either catalog)", (r) => r.editions?.some((e) => e.number_of_pages) || r.hc?.pages],
  ["first-published year", (r) => r.doc?.first_publish_year ?? r.hc?.release_year], ["subjects", (r) => r.work?.subjects?.length], ["subjects or genres", (r) => labelText(r)],
  ["fiction or nonfiction said outright", (r) => /\b(non-?fiction|fiction|biography|memoir|history)\b/.test(labelText(r))], ["young adult or children said outright", (r) => /young adult|juvenile|children/.test(labelText(r))],
  ["English edition", (r) => r.editions?.some(english)], ["language missing on every edition", (r) => r.editions?.length && !r.editions.some((e) => e.languages?.length)], ["translated from", (r) => r.editions?.some((e) => e.translated_from?.length)],
  ["series named", (r) => r.editions?.some((e) => e.series?.length)], ["publisher", (r) => r.editions?.some((e) => e.publishers?.length)], ["ISBN-13", (r) => r.editions?.some((e) => e.isbn_13?.length)], ["cover (Open Library)", (r) => r.doc?.cover_i],
];
console.log(`\n${looked.length} books: how many have each fact (well known / lesser known)`);
for (const [name, test] of has) {
  const n = (band?: string) => looked.filter((x) => (!band || x.band === band) && test(x.r)).length;
  console.log(`- ${name}: ${n()} (${n("known")} / ${n("lesser")})`);
}
console.log(`Of ${looked.filter((x) => x.band === "known").length} well known and ${looked.filter((x) => x.band === "lesser").length} lesser known.`);

const store = bookPipelineStore(await booksDb());
const outcomes = new Map<string, number>();
const note = (what: string) => outcomes.set(what, (outcomes.get(what) ?? 0) + 1);
let bytes = 0;
const ids: string[] = [];
for (const { r } of looked) {
  const book = toBook(r);
  if (!book) { note("not found in either catalog"); continue; }
  try {
    const result = await store.saveBook(book);
    note(result.outcome);
    if ("id" in result) ids.push(result.id);
    if (r.doc) await store.saveSourceRecord({ source: "openlibrary", id: last(r.doc.key), data: { doc: r.doc, work: r.work, editions: r.editions }, fetchedAt: new Date() });
    bytes += JSON.stringify(r).length;
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    // The rule's name says what was wrong ("editions_pages_check"); anything else quoted may be a title.
    note(`refused: ${why.match(/constraint "([^"]+)"/)?.[1] ?? why.replace(/"[^"]*"/g, "…").slice(0, 120)}`);
  }
}
const back = await store.byIds(ids);
console.log(`\nSaved into a practice database:\n${[...outcomes].map(([what, n]) => `- ${what}: ${n}`).join("\n")}\n- read back: ${back.length} of ${ids.length}; ready for a length question (page count known): ${back.filter((b) => b.pages).length}\n- raw catalog data: about ${Math.round(bytes / 1024 / Math.max(1, ids.length))} KB a book`);
