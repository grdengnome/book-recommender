// The books contract on Postgres (lib/contracts/books.ts). Standard Postgres only, so the host can
// change without touching this file (decision 6.22).
import type { BookInput, BookPipelineStore, BookRecord, BookSource, BookStore, HiddenReason, SaveOutcome, Sourced, StoredTag, TagSetInput } from "@/lib/contracts/books";
import { CANT_TELL, isMood, TRAIT_NAMES, VOCABULARY } from "@/lib/tags/vocabulary";
import type { Db } from "./db";
import { authorId, bookId, editionId, matchKey } from "./ids";

// Each optional fact and its column.
const FACTS = {
  description: "description",
  firstPublishedYear: "first_published_year",
  originalTitle: "original_title",
  otherTitles: "other_titles",
  originalLanguage: "original_language",
  category: "category",
  form: "form",
  audience: "audience",
  seriesName: "series_name",
  seriesPosition: "series_position",
  editionCount: "edition_count",
} as const satisfies Partial<Record<keyof BookInput, string>>;
type Fact = keyof typeof FACTS;
const FACT_NAMES = Object.keys(FACTS) as Fact[];

const known = <T,>(v: T | null | undefined): v is T => v !== null && v !== undefined;
// Leaves out unknown facts, so a caller sees "not there" and never null.
const drop = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => known(v))) as { [K in keyof T]: NonNullable<T[K]> };

interface Row {
  id: string;
  status: BookRecord["status"];
  title: string;
  description: string | null;
  first_published_year: number | null;
  original_title: string | null;
  other_titles: string[] | null;
  original_language: string | null;
  category: BookRecord["category"] | null;
  form: BookRecord["form"] | null;
  audience: BookRecord["audience"] | null;
  series_name: string | null;
  series_position: string | number | null;
  pages: number | null;
  isbn13: string | null;
  publisher: string | null;
  cover_url: string | null;
  cover_source: BookSource | null;
  cover_terms: string | null;
  set_id: string | null;
  summary: string | null;
}

// Text Postgres can hold: no NUL characters, no half-characters (a cut-off emoji).
function clean<T>(v: T): T {
  if (typeof v === "string") return v.replaceAll("\0", "").toWellFormed() as T;
  if (Array.isArray(v)) return v.map(clean) as T;
  if (v && typeof v === "object" && !(v instanceof Date)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [clean(k), clean(x)])) as T;
  return v;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Gives a book that lost its default edition or cover another one: an edition with a page count
// first, English before others; any cover that may be shown.
async function fillDefaults(tx: Db, ids: string[]): Promise<void> {
  await tx.query("update catalog.works w set default_edition_id = (select e.id from catalog.editions e where e.work_id = w.id order by e.pages is null, e.language is distinct from 'eng', e.id limit 1) where w.id = any($1::uuid[]) and w.default_edition_id is null", [ids]);
  await tx.query("update catalog.works w set default_cover_id = (select c.id from catalog.covers c where c.work_id = w.id and not exists (select from catalog.hidden_covers h where h.source = c.source and h.source_ref = c.source_ref) order by c.id limit 1) where w.id = any($1::uuid[]) and w.default_cover_id is null", [ids]);
}

export function bookStore(db: Db): BookStore {
  return {
    async byIds(ids) {
      const valid = ids.filter((id) => UUID.test(id));
      if (!valid.length) return [];
      const asked = await db.query<{ asked: string; id: string }>("select id::text as asked, coalesce(merged_into, id)::text as id from catalog.book_ids where id = any($1::uuid[])", [valid]);
      const now = new Map(asked.map((a) => [a.asked, a.id]));
      const wanted = [...new Set(ids.map((id) => now.get(id.toLowerCase())).filter(known))];
      const rows = await db.query<Row>(
        `select w.id::text as id, w.status, w.title, w.description, w.first_published_year, w.original_title, w.other_titles, w.original_language,
                w.category, w.form, w.audience, w.series_name, w.series_position,
                e.pages, e.isbn13, e.publisher, c.url as cover_url, c.source as cover_source, c.terms as cover_terms,
                t.id::text as set_id, case when t.summary_problem is null then t.summary end as summary
           from catalog.works w
           left join catalog.editions e on e.id = w.default_edition_id
           left join catalog.covers c on c.id = w.default_cover_id and not exists (select from catalog.hidden_covers h where h.source = c.source and h.source_ref = c.source_ref)
           left join catalog.tag_sets t on t.work_id = w.id and t.is_current
          where w.id = any($1::uuid[]) and w.status <> 'withdrawn'`,
        [wanted],
      );
      const authors = await db.query<{ work_id: string; name: string }>("select wa.work_id::text as work_id, a.name from catalog.work_authors wa join catalog.authors a on a.id = wa.author_id where wa.work_id = any($1::uuid[]) order by wa.position, a.name", [wanted]);
      const subjects = await db.query<{ work_id: string; name: string }>("select distinct work_id::text as work_id, name from catalog.work_labels where work_id = any($1::uuid[]) and kind = 'subject' order by name", [wanted]);
      const tags = await db.query<{ work_id: string; trait: StoredTag["trait"]; tag: string; strength: StoredTag["strength"] | null }>(
        "select s.work_id::text as work_id, t.trait, t.tag, t.strength from catalog.work_tags t join catalog.tag_sets s on s.id = t.set_id where s.is_current and s.work_id = any($1::uuid[]) order by t.trait, array_position(array['strong', 'clear', 'hint'], t.strength), t.tag",
        [wanted],
      );
      const of = <T extends { work_id: string }>(list: T[], id: string) => list.filter((x) => x.work_id === id);
      const books = new Map(rows.map((r): [string, BookRecord] => [r.id, drop({
        id: r.id,
        status: r.status,
        title: r.title,
        authors: of(authors, r.id).map((a) => a.name),
        description: r.description,
        firstPublishedYear: r.first_published_year,
        originalTitle: r.original_title,
        otherTitles: r.other_titles,
        originalLanguage: r.original_language,
        category: r.category,
        form: r.form,
        audience: r.audience,
        seriesName: r.series_name,
        // Some drivers return decimals as text.
        seriesPosition: known(r.series_position) ? Number(r.series_position) : null,
        pages: r.pages,
        isbn13: r.isbn13,
        publisher: r.publisher,
        subjects: of(subjects, r.id).map((s) => s.name),
        cover: known(r.cover_url) ? { url: r.cover_url, source: r.cover_source!, terms: r.cover_terms! } : null,
        summary: r.summary,
        tags: of(tags, r.id).map(({ trait, tag, strength }) => drop({ trait, tag, strength })),
      }) as BookRecord]));
      return wanted.map((id) => books.get(id)).filter(known);
    },
  };
}

export function bookPipelineStore(db: Db): BookPipelineStore {
  return {
    ...bookStore(db),

    async exportPermanent() {
      const ids = await db.query<{ id: string; merged_into: string | null }>("select id::text as id, merged_into::text as merged_into from catalog.book_ids order by id");
      const external = await db.query<{ source: "openlibrary" | "hardcover"; id: string; book: string }>("select source, external_id as id, book_id::text as book from catalog.external_ids order by source, external_id");
      const hiddenCovers = await db.query<{ source: "openlibrary" | "hardcover"; ref: string; reason: HiddenReason }>("select source, source_ref as ref, reason from catalog.hidden_covers order by source, source_ref");
      return { ids: ids.map((i) => ({ id: i.id, ...(i.merged_into ? { mergedInto: i.merged_into } : {}) })), external, hiddenCovers };
    },

    restorePermanent: (list) => db.transaction(async (tx) => {
      if ((await tx.query("select id from catalog.book_ids limit 1")).length) throw new Error("The permanent record can only be restored into an empty database");
      await tx.query("insert into catalog.book_ids (id) select unnest($1::uuid[])", [list.ids.map((i) => i.id)]);
      const merged = list.ids.filter((i) => i.mergedInto);
      await tx.query("update catalog.book_ids b set merged_into = m.into_id from unnest($1::uuid[], $2::uuid[]) as m(id, into_id) where b.id = m.id", [merged.map((i) => i.id), merged.map((i) => i.mergedInto)]);
      await tx.query("insert into catalog.external_ids (source, external_id, book_id) select * from unnest($1::text[], $2::text[], $3::uuid[])", [list.external.map((e) => e.source), list.external.map((e) => e.id), list.external.map((e) => e.book)]);
      for (const h of list.hiddenCovers) await hideCover(tx, h.source, h.ref, h.reason);
    }),

    hideCover: (source, ref, reason) => db.transaction((tx) => hideCover(tx, source, ref, reason)),

    async saveSourceRecord(r) {
      await db.query(
        `insert into catalog.source_records (source, external_id, fetched_at, data) values ($1, $2, $3::timestamptz, $4::text::jsonb)
         on conflict (source, external_id) do update set fetched_at = excluded.fetched_at, data = excluded.data`,
        [r.source, r.id, r.fetchedAt.toISOString(), JSON.stringify(clean(r.data))],
      );
    },

    saveBook: (book) => db.transaction((tx) => saveBook(tx, clean(book))),
    saveTags: (id, set) => db.transaction((tx) => saveTags(tx, id, clean(set))),

    mergeBooks: (keep, gone) => db.transaction(async (tx) => {
      if (keep === gone) throw new Error("A book can't be merged into itself");
      const ids = await tx.query("select id from catalog.book_ids where id = any($1::uuid[]) and merged_into is null", [[keep, gone]]);
      if (ids.length !== 2) throw new Error("Both books must exist and not already be merged");
      // Either may be only an ID, if nothing has been saved under it since a rebuild. But a stored book
      // is never merged into a bare ID or a withdrawn book, which would lose it.
      const found = await tx.query<{ id: string; status: string }>("select id::text as id, status from catalog.works where id = any($1::uuid[]) for update", [[keep, gone]]);
      const kept = found.find((w) => w.id === keep);
      if (kept ? kept.status === "withdrawn" : found.length) throw new Error("A book can only be merged into one that's on the shelf");
      await tx.query("update catalog.external_ids set book_id = $1 where book_id = $2", [keep, gone]);
      await tx.query("update catalog.editions set work_id = $1 where work_id = $2", [keep, gone]);
      await tx.query("update catalog.covers g set work_id = $1 where g.work_id = $2 and not exists (select from catalog.covers k where k.work_id = $1 and k.source = g.source and k.source_ref = g.source_ref)", [keep, gone]);
      await tx.query("update catalog.tag_sets set work_id = $1 where work_id = $2 and not exists (select from catalog.tag_sets k where k.work_id = $1)", [keep, gone]);
      await tx.query("delete from catalog.works where id = $1", [gone]);
      // Older pointers move too, so an ID is never more than one step from its book.
      await tx.query("update catalog.book_ids set merged_into = $1 where merged_into = $2 or id = $2", [keep, gone]);
      await fillDefaults(tx, [keep]);
    }),

    removeSource: (source) => db.transaction(async (tx) => {
      const touched = new Set<string>();
      const note = (rows: Array<{ id: string }>) => rows.forEach((r) => touched.add(r.id));
      const withdrawn = await tx.query<{ id: string }>("update catalog.works set status = 'withdrawn', title = '(withdrawn)', match_key = '', sources = sources - 'title', updated_at = now() where sources->'title'->>'source' = $1 returning id::text as id", [source]);
      for (const f of FACT_NAMES) note(await tx.query(`update catalog.works set ${FACTS[f]} = null, sources = sources - $2::text where sources->$2::text->>'source' = $1 returning id::text as id`, [source, f]));
      note(await tx.query("delete from catalog.tag_sets where $1 = any(made_from) returning work_id::text as id", [source]));
      // The lookalike key holds the author's surname, so it goes with the author until the book is saved again.
      await tx.query("update catalog.works set match_key = '' where id in (select work_id from catalog.work_authors where source = $1)", [source]);
      for (const table of ["work_labels", "editions", "covers", "work_authors"]) note(await tx.query(`delete from catalog.${table} where source = $1 returning work_id::text as id`, [source]));
      await tx.query("delete from catalog.authors a where not exists (select from catalog.work_authors wa where wa.author_id = a.id)");
      await tx.query("delete from catalog.external_ids where source = $1", [source]);
      await tx.query("delete from catalog.source_records where source = $1", [source]);
      await fillDefaults(tx, [...touched]);
      const review = await tx.query("update catalog.works set status = 'needs_review', updated_at = now() where id = any($1::uuid[]) and status <> 'withdrawn' returning id", [[...touched]]);
      return { withdrawn: withdrawn.length, needReview: review.length };
    }),
  };
}

async function hideCover(tx: Db, source: string, ref: string, reason: HiddenReason): Promise<void> {
  await tx.query("insert into catalog.hidden_covers (source, source_ref, reason) values ($1, $2, $3) on conflict do nothing", [source, ref, reason]);
  // A book that showed it gets another of its covers, if it has one.
  const showed = await tx.query<{ id: string }>("update catalog.works w set default_cover_id = null from catalog.covers c where c.id = w.default_cover_id and c.source = $1 and c.source_ref = $2 returning w.id::text as id", [source, ref]);
  await fillDefaults(tx, showed.map((w) => w.id));
}

async function saveBook(tx: Db, book: BookInput): Promise<SaveOutcome> {
  if (!book.externalIds.length) throw new Error(`"${book.title.value}" has no outside ID`);
  if (!book.authors.length) throw new Error(`"${book.title.value}" has no author`);
  const key = matchKey(book.title.value, book.authors[0].name);

  // Which of our books are these outside IDs? Look at the ones on file, and at the ID each would have been
  // given if a book was first saved with it: its source may have been taken out since and come back.
  // An ID that was merged leads to the book it became.
  const owners = await tx.query<{ id: string }>(
    `select x.book_id::text as id from catalog.external_ids x join unnest($1::text[], $2::text[]) as w(source, external_id) on w.source = x.source and w.external_id = x.external_id
     union select coalesce(merged_into, id)::text from catalog.book_ids where id = any($3::uuid[]) order by id`,
    [book.externalIds.map((e) => e.source), book.externalIds.map((e) => e.id), book.externalIds.map(bookId)],
  );
  if (owners.length > 1) return { outcome: "conflict", between: owners.map((o) => o.id) };
  const before = owners[0];
  const id = before?.id ?? bookId(book.externalIds[0]);
  if (!before) {
    const alike = await tx.query<{ id: string }>("select id::text as id from catalog.works where match_key = $1 and status <> 'withdrawn' order by id", [key]);
    const unchecked = alike.map((a) => a.id).filter((id) => !book.notSameAs?.includes(id));
    if (unchecked.length) return { outcome: "possible duplicate", of: unchecked };
  }
  const stored = (await tx.query("select id from catalog.works where id = $1", [id])).length > 0;
  await tx.query("insert into catalog.book_ids (id) values ($1) on conflict do nothing", [id]);

  const facts = FACT_NAMES.map((f) => book[f] as Sourced<unknown> | undefined);
  const sources = Object.fromEntries([["title", book.title] as const, ...FACT_NAMES.map((f, i) => [f, facts[i]] as const)]
    .flatMap(([name, fact]) => (fact ? [[name, { source: fact.source, ...(fact.unsure ? { unsure: true } : {}) }]] : [])));
  const columns = ["status", "title", "match_key", "sources", ...Object.values(FACTS)];
  const values = [book.status, book.title.value, key, JSON.stringify(sources), ...facts.map((f) => f?.value ?? null)];
  // The saved view replaces the old one whole, so a fact a source no longer gives doesn't linger.
  await tx.query(
    `insert into catalog.works (id, ${columns.join(", ")}) values ($1, ${columns.map((c, i) => `$${i + 2}${c === "sources" ? "::text::jsonb" : ""}`).join(", ")})
     on conflict (id) do update set ${columns.map((c) => `${c} = excluded.${c}`).join(", ")}, default_edition_id = null, default_cover_id = null, updated_at = now()`,
    [id, ...values],
  );
  for (const e of book.externalIds) await tx.query("insert into catalog.external_ids (source, external_id, book_id) values ($1, $2, $3) on conflict do nothing", [e.source, e.id, id]);

  await tx.query("delete from catalog.work_authors where work_id = $1", [id]);
  for (const [i, a] of book.authors.entries()) {
    const author = authorId(a);
    await tx.query("insert into catalog.authors (id, name) values ($1, $2) on conflict (id) do update set name = excluded.name", [author, a.name]);
    await tx.query("insert into catalog.work_authors (work_id, author_id, position, source) values ($1, $2, $3, $4) on conflict do nothing", [id, author, i, a.source]);
  }

  await tx.query("delete from catalog.work_labels where work_id = $1", [id]);
  if (book.labels.length) {
    await tx.query("insert into catalog.work_labels (work_id, kind, name, source) select $1, k, n, s from unnest($2::text[], $3::text[], $4::text[]) as l(k, n, s) on conflict do nothing",
      [id, book.labels.map((l) => l.kind), book.labels.map((l) => l.name), book.labels.map((l) => l.source)]);
  }

  const editions = book.editions.map((e) => ({ ...e, id: editionId(id, e.externalId) }));
  await tx.query("delete from catalog.editions where work_id = $1 and not (id = any($2::uuid[]))", [id, editions.map((e) => e.id)]);
  for (const e of editions) {
    await tx.query(
      `insert into catalog.editions (id, work_id, source, format, pages, published_year, publisher, language, isbn13, translator) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       on conflict (id) do update set format = excluded.format, pages = excluded.pages, published_year = excluded.published_year,
         publisher = excluded.publisher, language = excluded.language, isbn13 = excluded.isbn13, translator = excluded.translator`,
      [e.id, id, e.externalId.source, e.format ?? null, e.pages ?? null, e.publishedYear ?? null, e.publisher ?? null, e.language ?? null, e.isbn13 ?? null, e.translator ?? null],
    );
  }
  const main = book.defaultEdition ? editionId(id, book.defaultEdition) : editions[0]?.id;
  if (main && !editions.some((e) => e.id === main)) throw new Error(`"${book.title.value}": the default edition isn't one of its editions`);
  if (main) await tx.query("update catalog.works set default_edition_id = $2 where id = $1", [id, main]);

  if (book.cover) {
    const c = book.cover;
    const edition = c.edition ? editionId(id, c.edition) : null;
    if (edition && !editions.some((e) => e.id === edition)) throw new Error(`"${book.title.value}": the cover's edition isn't one of its editions`);
    await tx.query(
      `insert into catalog.covers (work_id, source, source_ref, url, width, height, terms, edition_id, publisher, checked_real) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       on conflict (work_id, source, source_ref) do update set url = excluded.url, width = excluded.width, height = excluded.height, terms = excluded.terms,
         edition_id = excluded.edition_id, publisher = excluded.publisher, checked_real = excluded.checked_real or covers.checked_real, fetched_at = now()`,
      [id, c.source, c.ref, c.url, c.width ?? null, c.height ?? null, c.terms, edition, c.publisher ?? null, c.checkedReal ?? false],
    );
    await tx.query("update catalog.works set default_cover_id = (select id from catalog.covers c where work_id = $1 and source = $2 and source_ref = $3 and not exists (select from catalog.hidden_covers h where h.source = c.source and h.source_ref = c.source_ref)) where id = $1", [id, c.source, c.ref]);
    await fillDefaults(tx, [id]); // this cover may be hidden: show another, if there is one
  }
  return { outcome: stored ? "updated" : "added", id };
}

async function saveTags(tx: Db, asked: string, { tags, ...set }: TagSetInput): Promise<void> {
  const [book] = await tx.query<{ id: string }>("select w.id::text as id from catalog.book_ids b join catalog.works w on w.id = coalesce(b.merged_into, b.id) where b.id = $1", [asked]);
  if (!book) throw new Error("There's no such book to tag");
  const id = book.id;
  if (set.vocabulary !== VOCABULARY.version) throw new Error(`Tags made with vocabulary ${set.vocabulary}, but the list is ${VOCABULARY.version}: tag the book again`);
  const rows: StoredTag[] = [
    ...tags.moods.map((m) => ({ trait: "mood" as const, tag: m.tag, strength: m.strength })),
    // "Can't tell" is stored as nothing: unknown is never a value.
    ...TRAIT_NAMES.filter((t) => tags.traits[t] !== CANT_TELL).map((t) => ({ trait: t, tag: tags.traits[t] as string })),
  ];
  for (const r of rows) if (r.trait === "mood" ? !isMood(r.tag) : !Object.hasOwn(VOCABULARY.traits[r.trait], r.tag)) throw new Error(`"${r.tag}" isn't on our list for ${r.trait}`);
  await tx.query("update catalog.tag_sets set is_current = false where work_id = $1 and is_current", [id]);
  const [{ id: setId }] = await tx.query<{ id: string }>(
    `insert into catalog.tag_sets (work_id, model, tagger, vocabulary, made_from, summary, summary_problem, no_tag_fits, thin)
     values ($1, $2, $3, $4, $5::text[], $6, $7, $8::text[], $9) returning id::text as id`,
    [id, set.model, set.tagger, set.vocabulary, set.madeFrom, tags.summary || null, tags.summaryProblem ?? null, tags.noTagFits, tags.thin],
  );
  for (const r of rows) await tx.query("insert into catalog.work_tags (set_id, trait, tag, strength) values ($1::text::bigint, $2, $3, $4)", [setId, r.trait, r.tag, r.strength ?? null]);
}
