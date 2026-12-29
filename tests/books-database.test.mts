// The books side of the database (decisions 6.17, 6.32, 6.33, 14.7), run on a real Postgres in memory:
// what's saved comes back whole, the same book is never stored twice by accident, IDs survive a
// rebuild, a source can be taken out cleanly, and the app's login can only read.
import { before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type { BookInput, BookPipelineStore, TagSetInput } from "@/lib/contracts/books";
import type { Db } from "@/lib/books/db";
import { bookId } from "@/lib/books/ids";
import { migrate, readMigrations } from "@/lib/books/migrate";
import { bookPipelineStore } from "@/lib/books/store";
import { VOCABULARY } from "@/lib/tags/vocabulary";
import { booksDb, emptyDb } from "./support/db";

let db: Db;
let store: BookPipelineStore;
before(async () => {
  db = await booksDb();
  store = bookPipelineStore(db);
});
beforeEach(() => db.exec("truncate catalog.book_ids, catalog.hidden_covers, catalog.authors, catalog.source_records cascade"));

const ol = (id: string) => ({ source: "openlibrary" as const, id });
const hc = (id: string) => ({ source: "hardcover" as const, id });

const river = (over: Partial<BookInput> = {}): BookInput => ({
  externalIds: [ol("OL1W"), hc("11")],
  status: "complete",
  title: { value: "The River Clerk: A Novel", source: "openlibrary" },
  authors: [{ name: "Ada Moss", source: "openlibrary", externalId: "OL1A" }, { name: "Bo Lind", source: "openlibrary" }],
  description: { value: "A clerk counts what the river takes.", source: "hardcover" },
  firstPublishedYear: { value: 1987, source: "openlibrary" },
  originalLanguage: { value: "swe", source: "openlibrary" },
  category: { value: "fiction", source: "ours" },
  form: { value: "novel", source: "ours" },
  audience: { value: "adult", source: "ours", unsure: true },
  seriesName: { value: "The Clerks", source: "openlibrary" },
  seriesPosition: { value: 1.5, source: "openlibrary" },
  editionCount: { value: 12, source: "openlibrary" },
  labels: [{ kind: "subject", name: "Rivers", source: "openlibrary" }, { kind: "mood", name: "dark", source: "hardcover" }, { kind: "genre", name: "Literary", source: "hardcover" }],
  editions: [
    { externalId: ol("OL1M"), format: "paperback", pages: 240, publisher: "Heron", language: "eng", isbn13: "9780000000001" },
    { externalId: ol("OL2M"), format: "hardback", pages: 300, language: "eng" },
  ],
  defaultEdition: ol("OL2M"),
  cover: { source: "openlibrary", ref: "77", url: "https://covers.openlibrary.org/b/id/77-L.jpg", terms: "display only, credit and link back" },
  ...over,
});
const small = (n: number, over: Partial<BookInput> = {}): BookInput => ({
  externalIds: [ol(`OL${n}W`)], status: "thin", title: { value: `Book ${n}`, source: "openlibrary" }, authors: [{ name: `Writer ${n}`, source: "openlibrary" }], labels: [], editions: [], ...over,
});
const tagSet = (over: Partial<TagSetInput> = {}): TagSetInput => ({
  model: "claude-haiku-5-5", tagger: "tagger-v3", vocabulary: VOCABULARY.version, madeFrom: ["openlibrary"],
  tags: { moods: [{ tag: "tender", strength: "hint" }, { tag: "bleak", strength: "strong" }], traits: { pace: "slow", focus: "can't tell", style: "can't tell", ideas: "think", ending: "can't tell" }, noTagFits: ["dread"], summary: "A clerk counts losses.", thin: false, outsideList: [] },
  ...over,
});
const save = async (b: BookInput) => {
  const r = await store.saveBook(b);
  assert.ok("id" in r, JSON.stringify(r));
  return r.id;
};
const count = async (table: string) => Number((await db.query<{ n: string }>(`select count(*)::text as n from catalog.${table}`))[0].n);

test("a saved book comes back whole, with its default edition, cover and current tags", async () => {
  const id = await save(river());
  await store.saveTags(id, tagSet());
  const [b] = await store.byIds([id]);
  assert.deepEqual(b, {
    id, status: "complete", title: "The River Clerk: A Novel", authors: ["Ada Moss", "Bo Lind"], description: "A clerk counts what the river takes.",
    firstPublishedYear: 1987, originalLanguage: "swe", category: "fiction", form: "novel", audience: "adult", seriesName: "The Clerks", seriesPosition: 1.5,
    pages: 300, subjects: ["Rivers"],
    cover: { url: "https://covers.openlibrary.org/b/id/77-L.jpg", source: "openlibrary", terms: "display only, credit and link back" },
    summary: "A clerk counts losses.",
    // Strongest first; "can't tell" is simply absent.
    tags: [{ trait: "ideas", tag: "think" }, { trait: "mood", tag: "bleak", strength: "strong" }, { trait: "mood", tag: "tender", strength: "hint" }, { trait: "pace", tag: "slow" }],
  });
  // Each fact knows its source, and a guess says it's one.
  const [{ sources }] = await db.query<{ sources: Record<string, unknown> }>("select sources from catalog.works");
  assert.deepEqual([sources.description, sources.audience], [{ source: "hardcover" }, { source: "ours", unsure: true }]);
});

test("an unknown fact is absent, never null or a placeholder, and the fame signal isn't in a book's record", async () => {
  const [b] = await store.byIds([await save(small(1, { editionCount: { value: 900, source: "openlibrary" } }))]);
  assert.deepEqual(b, { id: b.id, status: "thin", title: "Book 1", authors: ["Writer 1"], subjects: [], tags: [] });
});

test("books come back in the order asked for; unknown IDs are left out", async () => {
  const ids = [await save(small(1)), await save(small(2)), await save(small(3))];
  const asked = ["nope", ids[2], bookId(ol("nowhere")), ids[0], ids[2]];
  assert.deepEqual((await store.byIds(asked)).map((b) => b.id), [ids[2], ids[0]]);
  assert.deepEqual(await store.byIds([]), []);
});

test("saving a book again updates it whole: the same ID, and nothing stale left behind", async () => {
  const id = await save(river());
  await store.saveTags(id, tagSet());
  // Only Hardcover's ID is given this time, and Open Library no longer gives a language or a series.
  const again = await store.saveBook(river({ externalIds: [hc("11")], title: { value: "The River Clerk", source: "openlibrary" }, originalLanguage: undefined, seriesName: undefined, authors: [{ name: "Ada Moss", source: "openlibrary", externalId: "OL1A" }], labels: [], editions: [{ externalId: ol("OL1M"), pages: 241 }], defaultEdition: undefined }));
  assert.deepEqual(again, { outcome: "updated", id });
  const [b] = await store.byIds([id]);
  assert.deepEqual([b.title, b.originalLanguage, b.seriesName, b.authors, b.subjects, b.pages, b.tags.length], ["The River Clerk", undefined, undefined, ["Ada Moss"], [], 241, 4]);
  assert.deepEqual([await count("works"), await count("editions"), await count("external_ids")], [1, 1, 2]);
});

test("a rebuild gives every book the ID it had, even one that gained an outside ID or was merged", async () => {
  const a = await save(river());
  // First known from Hardcover, found in Open Library later: its ID doesn't change.
  const gained = await save(small(5, { externalIds: [hc("50")] }));
  const grown = small(5, { externalIds: [ol("OL5W"), hc("50")] });
  assert.equal(await save(grown), gained);
  const [keep, gone] = [await save(small(6)), await save(small(7))];
  await store.mergeBooks(keep, gone);
  // Taking a cover down is our decision, so no source file could bring it back.
  await store.hideCover("openlibrary", "77", "taken down");
  const list = JSON.parse(JSON.stringify(await store.exportPermanent()));
  await assert.rejects(store.restorePermanent(list), /empty database/);

  await db.exec("truncate catalog.book_ids, catalog.hidden_covers, catalog.authors cascade");
  await store.restorePermanent(list);
  assert.deepEqual([await save(grown), await save(small(6)), await save(river())], [gained, keep, a]);
  assert.deepEqual((await store.byIds([gone])).map((b) => b.id), [keep]);
  assert.equal((await store.byIds([a]))[0].cover, undefined);
  assert.deepEqual(await store.exportPermanent(), list);
  // Written out, because a change here would break every ID readers' history points to.
  assert.equal(a, "280b2f4b-77cd-5020-88e7-6e08e630d05c");
});

test("a lookalike isn't saved until someone decides; a cleared one is", async () => {
  const id = await save(river());
  const twin = small(9, { title: { value: "THE RIVER CLERK", source: "openlibrary" }, authors: [{ name: "A. Moss", source: "openlibrary" }] });
  assert.deepEqual(await store.saveBook(twin), { outcome: "possible duplicate", of: [id] });
  assert.equal(await count("works"), 1);
  assert.equal((await store.saveBook({ ...twin, notSameAs: [id] })).outcome, "added");
  // Same title by someone else is a different book.
  assert.equal((await store.saveBook(small(10, { title: { value: "The River Clerk", source: "openlibrary" } }))).outcome, "added");
});

test("outside IDs that belong to two stored books are a conflict, and merging settles it for good", async () => {
  const [keep, gone, older] = [await save(small(1)), await save(small(2, { editions: [{ externalId: ol("OL7M"), pages: 90 }] })), await save(small(3))];
  const both = small(1, { externalIds: [ol("OL1W"), ol("OL2W")] });
  assert.deepEqual(await store.saveBook(both), { outcome: "conflict", between: [keep, gone].sort() });
  await store.mergeBooks(gone, older);
  await store.mergeBooks(keep, gone);
  // Every old ID still finds the book, however many merges ago.
  assert.deepEqual((await store.byIds([older, gone])).map((b) => b.id), [keep]);
  assert.deepEqual(await store.saveBook(both), { outcome: "updated", id: keep });
  await assert.rejects(store.mergeBooks(gone, keep), /not already be merged/);
  await assert.rejects(store.mergeBooks(keep, keep), /into itself/);
});

test("merging keeps what matters: pages, cover and tags aren't lost", async () => {
  const cover = { source: "openlibrary" as const, ref: "5", url: "https://x/5.jpg", terms: "t" };
  const [keep, gone] = [await save(small(1)), await save(small(2, { cover, editions: [{ externalId: ol("OL7M"), pages: 90 }] }))];
  await store.saveTags(gone, tagSet());
  await store.mergeBooks(keep, gone);
  const [b] = await store.byIds([keep]);
  assert.deepEqual([b.cover?.url, b.pages, b.tags.length], [cover.url, 90, 4]);
  // Tags sent to the old ID reach the book it became.
  await store.saveTags(gone, tagSet({ tags: { ...tagSet().tags, moods: [] } }));
  assert.equal((await store.byIds([keep]))[0].tags.length, 2);
  await assert.rejects(store.saveTags(bookId(ol("nowhere")), tagSet()), /no such book/);
});

test("a merge survives its source being taken out and coming back", async () => {
  const keep = await save(small(1));
  const second = small(2, { externalIds: [hc("9")], title: { value: "Beta", source: "hardcover" }, authors: [{ name: "Bo Quux", source: "hardcover" }] });
  const gone = await save(second);
  await store.mergeBooks(keep, gone);
  assert.deepEqual(await store.removeSource("hardcover"), { withdrawn: 0, needReview: 0 });
  assert.deepEqual(await store.saveBook(second), { outcome: "updated", id: keep });
  assert.deepEqual((await store.byIds([gone])).map((b) => b.id), [keep]);
});

test("two books can share an edition without touching each other", async () => {
  const omnibus = { externalId: ol("OL9M"), pages: 200 };
  const [a, b] = [await save(small(1, { editions: [omnibus] })), await save(small(2, { editions: [{ ...omnibus, pages: 210 }] }))];
  await save(small(2));
  assert.deepEqual((await store.byIds([a, b])).map((x) => x.pages), [200, undefined]);
});

test("retagging keeps the old set, and only the newest counts", async () => {
  const id = await save(small(1));
  await store.saveTags(id, tagSet());
  await store.saveTags(id, tagSet({ model: "another-model", tags: { ...tagSet().tags, moods: [{ tag: "funny", strength: "clear" }], summary: "It ends.0", summaryProblem: "text runs on after a full stop" } }));
  const [b] = await store.byIds([id]);
  assert.deepEqual(b.tags.filter((t) => t.trait === "mood"), [{ trait: "mood", tag: "funny", strength: "clear" }]);
  // A summary with a slip is kept for the record and never handed out.
  assert.equal(b.summary, undefined);
  assert.deepEqual(await db.query("select model, is_current from catalog.tag_sets order by id"), [{ model: "claude-haiku-5-5", is_current: false }, { model: "another-model", is_current: true }]);
});

test("tags outside our list, or from an older list, are refused, and the current set survives", async () => {
  const id = await save(small(1));
  await store.saveTags(id, tagSet());
  const t = tagSet().tags;
  await assert.rejects(store.saveTags(id, tagSet({ tags: { ...t, moods: [{ tag: "gripping", strength: "clear" }] } })), /isn't on our list/);
  await assert.rejects(store.saveTags(id, tagSet({ tags: { ...t, traits: { ...t.traits, pace: "brisk" } } })), /isn't on our list/);
  await assert.rejects(store.saveTags(id, tagSet({ vocabulary: "v0.1" })), /tag the book again/);
  assert.equal((await store.byIds([id]))[0].tags.length, 4);
  // A mood without a strength can't be stored even by hand.
  await assert.rejects(db.query("insert into catalog.work_tags (set_id, trait, tag) select id, 'mood', 'funny' from catalog.tag_sets"), /check constraint/);
});

test("a bad record is refused whole: nothing of it is kept", async () => {
  const bad: Array<[Partial<BookInput>, RegExp]> = [
    [{ editions: [{ externalId: ol("OL1M"), pages: 0 }] }, /check constraint/],
    [{ editions: [{ externalId: ol("OL1M"), isbn13: "978-0" }] }, /check constraint/],
    [{ title: { value: "", source: "openlibrary" } }, /check constraint/],
    [{ cover: { source: "openlibrary", ref: "1", url: "http://x", terms: "t" } }, /check constraint/],
    [{ defaultEdition: ol("OL9M") }, /isn't one of its editions/],
    [{ cover: { source: "openlibrary", ref: "1", url: "https://x", terms: "t", edition: ol("OL9M") } }, /cover's edition/],
    [{ authors: [] }, /no author/],
    [{ externalIds: [] }, /no outside ID/],
  ];
  for (const [over, why] of bad) await assert.rejects(store.saveBook(small(1, over)), why);
  assert.deepEqual([await count("works"), await count("authors"), await count("external_ids")], [0, 0, 0]);
});

test("a hidden cover disappears at once from every book, and saving the book again doesn't bring it back", async () => {
  const cover = river().cover!;
  const ids = [await save(river()), await save(small(2, { cover }))];
  assert.equal((await store.byIds(ids)).filter((b) => b.cover).length, 2);
  await store.hideCover("openlibrary", "77", "taken down");
  await store.hideCover("openlibrary", "77", "stand-in");
  assert.equal((await store.byIds(ids)).filter((b) => b.cover).length, 0);
  await save(river());
  assert.equal((await store.byIds(ids)).filter((b) => b.cover).length, 0);
  // A book with another cover shows that one instead.
  for (const ref of ["80", "81"]) await save(small(1, { externalIds: [ol("OL30W")], title: { value: "Two covers", source: "openlibrary" }, cover: { ...cover, ref, url: `https://x/${ref}.jpg` } }));
  await store.hideCover("openlibrary", "81", "taken down");
  assert.equal((await store.byIds([bookId(ol("OL30W"))]))[0].cover?.url, "https://x/80.jpg");
  // Even when the catalog keeps offering the hidden one.
  await save(small(1, { externalIds: [ol("OL30W")], title: { value: "Two covers", source: "openlibrary" }, cover: { ...cover, ref: "81", url: "https://x/81.jpg" } }));
  assert.equal((await store.byIds([bookId(ol("OL30W"))]))[0].cover?.url, "https://x/80.jpg");
});

test("a withdrawn book found in another catalog keeps its ID, and one that's now two books is a conflict", async () => {
  const only = small(6, { externalIds: [hc("66")], title: { value: "Gamma", source: "hardcover" }, authors: [{ name: "Cy Fox", source: "hardcover" }] });
  const id = await save(only);
  await store.removeSource("hardcover");
  assert.deepEqual(await store.byIds([id]), []);
  assert.equal(await save(small(6, { externalIds: [ol("OL6W"), hc("66")] })), id);
  assert.equal((await store.byIds([id]))[0].title, "Book 6");

  const other = await save({ ...only, externalIds: [hc("67")], title: { value: "Delta", source: "hardcover" } });
  await store.removeSource("hardcover");
  const live = await save(small(7));
  assert.deepEqual(await store.saveBook(small(7, { externalIds: [ol("OL7W"), hc("67")] })), { outcome: "conflict", between: [other, live].sort() });
  // After a rebuild the withdrawn one is only an ID, and the conflict can still be settled.
  const list = await store.exportPermanent();
  await db.exec("truncate catalog.book_ids, catalog.authors cascade");
  await store.restorePermanent(list);
  await save(small(7));
  await assert.rejects(store.mergeBooks(other, live), /on the shelf/);
  await store.mergeBooks(live, other);
  assert.deepEqual((await store.byIds([other])).map((b) => b.id), [live]);

  // Straight after a rebuild both may be only IDs. They can still be merged, then saved as one book.
  const [a, b] = [await save(small(8)), await save(small(9))];
  const second = await store.exportPermanent();
  await db.exec("truncate catalog.book_ids, catalog.authors cascade");
  await store.restorePermanent(second);
  const both = small(8, { externalIds: [...small(8).externalIds, ...small(9).externalIds] });
  assert.equal((await store.saveBook(both)).outcome, "conflict");
  await store.mergeBooks(a, b);
  assert.equal(await save(both), a);
  assert.deepEqual((await store.byIds([b])).map((x) => x.id), [a]);
});

test("broken characters in catalog text are cleaned, not refused", async () => {
  await store.saveSourceRecord({ ...ol("OL1W"), data: { note: "half \ud83d, nul \0" }, fetchedAt: new Date(0) });
  const [b] = await store.byIds([await save(small(1, { description: { value: "a\0b \ud83d", source: "openlibrary" } }))]);
  assert.equal(b.description, "ab \ufffd");
});

test("taking Hardcover out leaves no trace of it, and the rest of the index stands", async () => {
  await store.saveSourceRecord({ ...ol("OL1W"), data: { title: "x" }, fetchedAt: new Date(0) });
  await store.saveSourceRecord({ ...hc("11"), data: { title: "x\0y" }, fetchedAt: new Date(0) });
  const mixed = await save(river());
  const plain = await save(small(5, { status: "complete" }));
  const only = await save(small(6, { externalIds: [hc("66")], title: { value: "Only Hardcover", source: "hardcover" }, authors: [{ name: "Cy Fox", source: "hardcover" }] }));
  // Its title is Open Library's, but its author, best edition and spelling of a shared name aren't.
  const split = await save(small(8, { status: "complete", authors: [{ name: "Quill Zorn", source: "hardcover" }, { name: "WRITER  5", source: "hardcover" }], editions: [{ externalId: hc("e1"), pages: 111, publisher: "Hardcover House" }, { externalId: ol("OL8M"), pages: 99 }] }));
  await store.saveTags(mixed, tagSet({ madeFrom: ["openlibrary", "hardcover"] }));
  await store.saveTags(plain, tagSet());

  assert.deepEqual(await store.removeSource("hardcover"), { withdrawn: 1, needReview: 2 });
  const left = await store.byIds([mixed, plain, split, only]);
  assert.deepEqual(left.map((b) => [b.id, b.status, b.description, b.tags.length]), [[mixed, "needs_review", undefined, 0], [plain, "complete", undefined, 4], [split, "needs_review", undefined, 0]]);
  assert.deepEqual([left[1].authors, left[2].pages], [["Writer 5"], 99]);
  assert.deepEqual([left[0].title, left[0].pages, left[0].cover?.source], ["The River Clerk: A Novel", 300, "openlibrary"]);
  // Look through every row of every table, not just the ones we thought of.
  const tables = await db.query<{ name: string }>("select table_name as name from information_schema.tables where table_schema = 'catalog'");
  for (const { name } of tables) {
    const rows = await db.query<{ row: string }>(`select row_to_json(t)::text as row from catalog.${name} t`);
    assert.ok(!rows.some((r) => /hardcover|Cy Fox|Zorn|the river takes/i.test(r.row) || r.row.includes("WRITER  5")), `${name} still holds something from Hardcover`);
  }
  // Found again elsewhere, a withdrawn book gets its old ID back if the source returns.
  assert.equal(await save(small(6, { externalIds: [hc("66")] })), only);
});

test("the app's login can read books and change nothing; the pipeline's can't change the structure", async () => {
  const id = await save(river());
  await store.saveTags(id, tagSet());
  const tables = (await db.query<{ name: string }>("select table_name as name from information_schema.tables where table_schema = 'catalog'")).map((t) => t.name);
  assert.ok(tables.length >= 10);
  try {
    await db.exec("set role books_reader");
    assert.equal((await store.byIds([id]))[0].tags.length, 4);
    for (const t of tables) {
      await assert.rejects(db.exec(`delete from catalog.${t}`), /permission denied/, `delete from ${t}`);
      await assert.rejects(db.exec(`truncate catalog.${t} cascade`), /permission denied/, `truncate ${t}`);
      await assert.rejects(db.exec(`insert into catalog.${t} default values`), /permission denied/, `insert into ${t}`);
    }
    await assert.rejects(db.exec("update catalog.works set title = 'x'"), /permission denied/);
    await assert.rejects(db.exec("drop schema catalog cascade"), /must be owner/);
    await assert.rejects(db.exec("create table catalog.sneaky (id int)"), /permission denied/);

    await db.exec("reset role; set role books_writer");
    assert.equal((await store.saveBook(river())).outcome, "updated");
    await store.saveTags(id, tagSet());
    await assert.rejects(db.exec("drop table catalog.works cascade"), /must be owner/);
    for (const sql of ["delete from catalog.book_ids", "update catalog.book_ids set id = gen_random_uuid()", "delete from catalog.hidden_covers"]) await assert.rejects(db.exec(sql), /permission denied/, sql);
    await store.mergeBooks(id, await save(small(3)));
    await store.hideCover("openlibrary", "1", "stand-in");
    await store.removeSource("hardcover");
  } finally {
    await db.exec("reset role");
  }
  // A table added later is covered too, without anyone remembering to grant it.
  await db.exec("create table catalog.later (id int)");
  try {
    await db.exec("set role books_reader");
    await db.query("select * from catalog.later");
    await assert.rejects(db.exec("delete from catalog.later"), /permission denied/);
  } finally {
    await db.exec("reset role; drop table catalog.later");
  }
});

test("setup changes run once, in order, whole, and an applied one can't be edited or skipped", async () => {
  const fresh = emptyDb();
  const all = readMigrations();
  assert.deepEqual(await migrate(fresh), all.map((m) => m.name));
  assert.deepEqual(await migrate(fresh), []);
  await assert.rejects(migrate(fresh, all.map((m, i) => (i ? m : { ...m, sql: `${m.sql}\n-- edited` }))), /Already applied, then edited: 0001/);
  await assert.rejects(migrate(fresh, all.slice(1)), /doesn't know: 0001/);
  await assert.rejects(migrate(fresh, [...all, { name: "0001-aaa.sql", sql: "select 1" }]), /Numbered before/);
  const broken = [...all, { name: "9999-broken.sql", sql: "create table catalog.half (id int); select nope();" }];
  await assert.rejects(migrate(fresh, broken));
  assert.deepEqual(await fresh.query("select to_regclass('catalog.half') as t"), [{ t: null }]);
});
