// Turns what Open Library and Hardcover say about one book into one record to save. A first, simple
// version, only for trying the design on real books (catalog-gaps.mts, browse-books.mts): the real
// one is the pipeline's (index stage 4).
import type { BookInput, EditionInput } from "@/lib/contracts/books";
import { hardcoverTags, type HardcoverBookRecord } from "@/lib/engine/sources/hardcover/findBook";

export interface OlDoc { key: string; title: string; author_name?: string[]; author_key?: string[]; author_alternative_name?: string[]; first_publish_year?: number; edition_count?: number; cover_i?: number }
export interface OlEdition { key: string; number_of_pages?: number; publishers?: string[]; publish_date?: string; languages?: Array<{ key: string }>; isbn_13?: string[]; physical_format?: string; series?: string[]; translated_from?: Array<{ key: string }> }
export interface OlWork { description?: string | { value?: string }; subjects?: string[] }
export interface Raw { doc?: OlDoc; work?: OlWork; editions?: OlEdition[]; hc?: HardcoverBookRecord; failed?: boolean }

export const last = (key: string) => key.split("/").pop()!;
export const text = (d: OlWork["description"]) => (typeof d === "string" ? d : d?.value ?? "").trim();
export const english = (e: OlEdition) => !!e.languages?.some((l) => l.key === "/languages/eng");
const year = (e: OlEdition) => Number(e.publish_date?.match(/\b(1[4-9]|20)\d\d\b/)?.[0]) || undefined;

export function toBook(r: Raw): BookInput | undefined {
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
  // Hardcover gives one page count for the book, not one per edition, and it's often the only one there is.
  if (hc?.pages && !editions.some((e) => e.pages)) editions.push({ externalId: { source: "hardcover", id: `book-${hc.id}` }, pages: hc.pages, english: false });
  const best = editions.find((e) => e.english && e.pages) ?? editions.find((e) => e.pages && e.externalId.source === "openlibrary") ?? editions[0];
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
