// Makes a private page for browsing real books the way the database holds them: the tag trial's 20
// practice books (never the sealed ones), saved into an in-memory copy of the database and read back.
// Free: it only uses what catalog-gaps.mts and the tag trial already saved on this machine.
//   node --no-warnings --import ./tests/support/resolve.mts scripts/browse-books.mts
// Writes .local/browse-books.html. It holds other people's book descriptions, so it's never committed
// or put online: download it and open it in a browser.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { ExternalId } from "@/lib/contracts/books";
import { bookPipelineStore } from "@/lib/books/store";
import sample from "../evals/tags/sample-v1.json" with { type: "json" };
import { loadRun, runFile } from "../evals/tags/files";
import { booksDb } from "../tests/support/db";
import { last, text, toBook, type Raw } from "./catalogRecords";

const RAW = ".local/catalog-gaps.json";
const OUT = ".local/browse-books.html";

async function main() {
  if (!existsSync(RAW)) throw new Error(`${RAW} isn't here. Run scripts/catalog-gaps.mts first (free, about 7 minutes).`);
  const saved = JSON.parse(readFileSync(RAW, "utf8")) as Record<string, Raw>;
  const run = ["practice-haiku", "practice"].find((name) => existsSync(runFile(name)));
  if (!run) throw new Error("No practice run of the tag trial is saved here, so there'd be no moods to show.");
  const { books: tagged, ...how } = loadRun(run);

  const db = await booksDb();
  const store = bookPipelineStore(db);
  const ids: string[] = [];
  let untagged = 0;
  for (const b of sample.books.filter((x) => x.split === "practice")) {
    const raw = saved[b.id];
    const book = raw && toBook(raw);
    if (!book) continue;
    const result = await store.saveBook(book);
    if (!("id" in result)) { console.log(`One book was held back: ${result.outcome}.`); continue; }
    ids.push(result.id);
    if (raw.doc) await store.saveSourceRecord({ source: "openlibrary", id: last(raw.doc.key), data: { doc: raw.doc, work: raw.work, editions: raw.editions }, fetchedAt: new Date() });
    const tags = tagged.find((t) => t.id === String(b.id))?.tags;
    if (!tags) { untagged++; continue; }
    // What the AI read in the trial: Hardcover's description, and subjects from both.
    const madeFrom: ExternalId["source"][] = [...(raw.hc ? ["hardcover" as const] : []), ...(raw.work?.subjects?.length || (!raw.hc && text(raw.work?.description)) ? ["openlibrary" as const] : [])];
    await store.saveTags(result.id, { model: how.model, tagger: how.tagger, vocabulary: how.vocabulary, madeFrom, tags });
  }

  // The same books as rows, table by table.
  const TABLES: Array<[name: string, holds: string, sql: string]> = [
    ["works", "One row for the book itself", "select w.* from catalog.works w where w.id = $1"],
    ["external_ids", "What other catalogs call it", "select * from catalog.external_ids where book_id = $1 order by source"],
    ["work_authors", "Who wrote it (with authors)", "select wa.*, a.name from catalog.work_authors wa join catalog.authors a on a.id = wa.author_id where wa.work_id = $1 order by position"],
    ["editions", "One row per published version", "select * from catalog.editions where work_id = $1 order by published_year nulls last, id"],
    ["work_labels", "Subjects, genres and moods from the catalogs", "select * from catalog.work_labels where work_id = $1 order by kind, name"],
    ["tag_sets", "Each time the AI tagged it", "select * from catalog.tag_sets where work_id = $1"],
    ["work_tags", "The AI's words from that tagging", "select t.* from catalog.work_tags t join catalog.tag_sets s on s.id = t.set_id where s.work_id = $1 order by trait, tag"],
    ["covers", "A link to each cover, not the image", "select * from catalog.covers where work_id = $1"],
  ];
  const books: unknown[] = [];
  for (const book of await store.byIds(ids)) {
    const tables: Array<{ name: string; holds: string; rows: Array<Record<string, unknown>> }> = [];
    for (const [name, holds, sql] of TABLES) {
      const rows = await db.query<Record<string, unknown>>(sql, [book.id]);
      tables.push({ name, holds, rows });
    }
    const rows = (name: string) => tables.find((t) => t.name === name)!.rows;
    books.push({ ...book, sources: rows("works")[0].sources, editions: rows("editions"), labels: rows("work_labels"), madeFrom: rows("tag_sets")[0]?.made_from ?? [], defaultEdition: rows("works")[0].default_edition_id, tables });
  }

  // "<" is escaped so no catalog text can end the script early; the page writes everything as plain text.
  const data = JSON.stringify({ model: how.model, books }).replaceAll("<", "\\u003c");
  mkdirSync(".local", { recursive: true });
  writeFileSync(OUT, readFileSync("scripts/browse-books.html", "utf8").replace("/*DATA*/null", () => data));
  console.log(`Made ${OUT} with ${books.length} books${untagged ? ` (${untagged} without moods)` : ""}. Download it and open it in a browser. Don't share it: the descriptions aren't ours.`);
}

main().catch((err: unknown) => {
  console.error(`Stopped: ${err instanceof Error ? err.message : err}`);
  process.exitCode = 1;
});
