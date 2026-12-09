// Draws the readers for the real-reader check (D3b plan, step 3; decision 3.19). Free: it reads the
// downloaded Goodreads files and looks books up in Open Library (no model calls). Writes the sample
// next to the data, outside the repo (it holds Goodreads ratings, which never enter the repo).
//
//   READERS_DATA=/workspaces/goodreads node --max-old-space-size=4096 --import ./tests/support/resolve.mts evals/real-readers/sample.mts
//
// 1. Every reader who qualifies under the plan's main rules, in a seeded order.
// 2. Walking that order, each reader's hidden books are tried (loved and disliked, each in a
//    seeded order); a book without a title or not found in Open Library is skipped and counted.
//    A reader needs 3 found of each; otherwise they're dropped (counted) and the next is drawn.
// 3. The first 30 complete readers are the test; the next 30 qualifying readers are the reserve.
import { createReadStream, existsSync, writeFileSync } from "node:fs";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import os from "node:os";
import path from "node:path";
import { CATALOG_VERSION, lookupFacts, type CatalogFacts } from "../judge/catalog";
import { remember } from "../judge/cache";
import { RULES, splitReader, toRating, type Rating } from "./qualify";
import { buildBrief, hiddenCandidates, PAIRS, readerOrder, RESERVE_READERS, sameAuthor, sameWork, TEST_READERS, type BookMeta } from "./sample";

const dir = (process.env.READERS_DATA || path.join(os.homedir(), "goodreads")).replace(/^~(?=$|\/)/, os.homedir());
// Remembered lookups and judge answers go next to the data too, never inside the repo (3.19).
process.env.EVAL_CACHE_DIR ||= path.join(dir, "cache");
const files = {
  interactions: path.join(dir, "goodreads_interactions_mystery_thriller_crime.json.gz"),
  books: path.join(dir, "goodreads_books_mystery_thriller_crime.json.gz"),
  authors: path.join(dir, "goodreads_book_authors.json.gz"),
};
for (const f of Object.values(files)) if (!existsSync(f)) throw new Error(`Not found: ${f} (see the D3b PR for the download)`);

async function* lines(file: string) {
  for await (const line of createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity })) {
    if (line.trim()) yield JSON.parse(line) as Record<string, unknown>;
  }
}

// 1. Ratings by reader, kept compact: [book, stars, time] triples.
console.log("Reading ratings…");
const byReader = new Map<string, number[]>();
for await (const rec of lines(files.interactions)) {
  const r = toRating(rec as Parameters<typeof toRating>[0]);
  if (!r || typeof rec.user_id !== "string" || !/^\d+$/.test(r.bookId)) continue;
  const list = byReader.get(rec.user_id) ?? byReader.set(rec.user_id, []).get(rec.user_id)!;
  list.push(Number(r.bookId), r.stars, r.time);
}
const ratingsOf = (id: string): Rating[] => {
  const t = byReader.get(id)!;
  const out: Rating[] = [];
  for (let i = 0; i < t.length; i += 3) out.push({ bookId: String(t[i]), stars: t[i + 1], time: t[i + 2] });
  return out;
};
const qualifying = [...byReader.keys()].filter((id) => splitReader(ratingsOf(id), RULES.main));
const order = readerOrder(qualifying);
console.log(`${qualifying.length.toLocaleString()} readers qualify; drawing in seeded order.`);

// The books any of the first few hundred readers could need (lookups stop once 30 are complete).
const LOOKAHEAD = 300;
const needed = new Set<string>();
for (const id of order.slice(0, LOOKAHEAD)) for (const r of ratingsOf(id)) needed.add(r.bookId);

console.log("Reading book details…");
const bookRaw = new Map<string, { title: string; authorId: string; ratingsCount: number; averageRating: number }>();
for await (const b of lines(files.books)) {
  const id = String(b.book_id);
  if (!needed.has(id)) continue;
  const authors = Array.isArray(b.authors) ? (b.authors as Array<{ author_id?: string; role?: string }>) : [];
  const main = authors.find((a) => !a.role) ?? authors[0];
  const title = String(b.title_without_series || b.title || "").trim();
  if (title && main?.author_id) bookRaw.set(id, { title, authorId: String(main.author_id), ratingsCount: Number(b.ratings_count) || 0, averageRating: Number(b.average_rating) || 0 });
}
const authorIds = new Set([...bookRaw.values()].map((b) => b.authorId));
const authorName = new Map<string, string>();
for await (const a of lines(files.authors)) if (authorIds.has(String(a.author_id))) authorName.set(String(a.author_id), String(a.name));
const meta = new Map<string, BookMeta>();
for (const [id, b] of bookRaw) {
  const author = authorName.get(b.authorId);
  if (author) meta.set(id, { title: b.title, author, ratingsCount: b.ratingsCount, averageRating: b.averageRating });
}

// 2. Walk the order until 30 readers are complete.
interface HiddenBook { bookId: string; title: string; author: string; ratingsCount: number; averageRating: number; sameAuthorAsProfile: boolean; facts: CatalogFacts }
const counts = { noDetails: 0, alsoInProfile: 0, notFound: 0, lookupFailed: 0, lookupIncomplete: 0, readersDropped: 0 };
const test: Array<{ id: string; brief: string; loved: HiddenBook[]; disliked: HiddenBook[] }> = [];
let walked = 0;
for (const id of order) {
  if (test.length >= TEST_READERS) break;
  if (walked >= LOOKAHEAD) throw new Error(`Walked ${LOOKAHEAD} readers without 30 complete; raise LOOKAHEAD`);
  walked++;
  const split = splitReader(ratingsOf(id), RULES.main)!;
  const cand = hiddenCandidates(id, split);
  const profileBooks = split.profile.map((r) => meta.get(r.bookId)).filter((m): m is BookMeta => !!m);
  const take = async (list: Rating[]) => {
    const got: HiddenBook[] = [];
    for (const r of list) {
      if (got.length >= PAIRS) break;
      const m = meta.get(r.bookId);
      if (!m) { counts.noDetails++; continue; }
      if (profileBooks.some((p) => sameWork(p, m))) { counts.alsoInProfile++; continue; }
      // Remembered like scoring's lookups (score.mts), so a rerun doesn't ask Open Library again.
      const facts = (await remember("facts", { v: CATALOG_VERSION, title: m.title, author: m.author }, () => lookupFacts(m.title, m.author), {
        keep: (x) => x.status !== "error" && !x.hardcoverError && !x.descriptionError,
      })).value;
      if (facts.status === "error") { counts.lookupFailed++; continue; }
      // Incomplete facts (a Hardcover or description fetch failed) would give the judge less to go
      // on and could never be remembered, so every run would pay again: skip them.
      if (facts.hardcoverError || facts.descriptionError) { counts.lookupIncomplete++; continue; }
      // The plan says "findable in Open Library": a book found only on Hardcover counts as not found.
      if (!facts.found || facts.source !== "openlibrary") { counts.notFound++; continue; }
      got.push({ bookId: r.bookId, title: m.title, author: m.author, ratingsCount: m.ratingsCount, averageRating: m.averageRating, sameAuthorAsProfile: profileBooks.some((p) => sameAuthor(p.author, m.author)), facts });
    }
    return got;
  };
  const loved = await take(cand.loved);
  const disliked = loved.length >= PAIRS ? await take(cand.disliked) : [];
  if (loved.length < PAIRS || disliked.length < PAIRS) { counts.readersDropped++; continue; }
  test.push({ id, brief: buildBrief(split.profile, meta), loved, disliked });
  console.log(`  reader ${test.length}/${TEST_READERS} ready`);
}

// 3. The reserve: the next 30 qualifying readers after the last one walked. Only their IDs are
// kept; resolving and grading them needs a reserve mode, built if a retest is ever needed.
const reserve = order.slice(walked, walked + RESERVE_READERS);
const out = path.join(dir, "real-readers-sample.json");
writeFileSync(out, JSON.stringify({ seed: "see evals/real-readers/sample.ts", rules: "main", qualifying: qualifying.length, walked, counts, test, reserve }, null, 2));
console.log(`\nTest readers: ${test.length} · reserve: ${reserve.length} · readers walked: ${walked} (dropped ${counts.readersDropped})`);
console.log(`Books skipped: ${counts.noDetails} without details · ${counts.alsoInProfile} also in the profile (another edition) · ${counts.notFound} not in Open Library · ${counts.lookupFailed} lookups failed · ${counts.lookupIncomplete} with incomplete facts`);
console.log(`Wrote ${out} (outside the repo)`);
