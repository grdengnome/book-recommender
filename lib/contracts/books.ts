// The books contract (decisions 6.17, 14.7): what the rest of the app knows about stored books.
// Only the build pipeline writes; the app only reads. The storage behind it is lib/books/.
// What the model or the judge may see of a book is a separate allow-list (6.26), never this shape.
import type { BookTags } from "@/lib/tags/tagBook";

// Where a fact came from. "ours" is something our own code worked out.
export type BookSource = "openlibrary" | "hardcover" | "ours";
export type BookStatus = "complete" | "thin" | "needs_review" | "withdrawn";
export type BookForm = "novel" | "novella" | "stories" | "essays" | "memoir" | "narrative-nonfiction" | "poetry" | "graphic-novel" | "play" | "other";
export type BookAudience = "adult" | "young-adult" | "children";
export type BookCategory = "fiction" | "nonfiction";

// A fact and its source. `unsure` marks a guess (an audience worked out from subjects, say).
// An unknown fact is left out, never guessed: unknown audience counts as adult (6.17), and a book
// with an unknown hard-rule fact is left out of a request that needs it (6.25).
export interface Sourced<T> {
  value: T;
  source: BookSource;
  unsure?: boolean;
}

export interface ExternalId {
  source: Exclude<BookSource, "ours">;
  id: string;
}

// Languages are three-letter codes, as Open Library uses ("eng", "swe").
export interface EditionInput {
  externalId: ExternalId;
  format?: string;
  pages?: number;
  publishedYear?: number;
  publisher?: string;
  language?: string;
  isbn13?: string;
  translator?: string;
}

export interface CoverInput {
  source: Exclude<BookSource, "ours">;
  // The source's own ID or link, kept so the credit and terms can always be traced (6.23).
  ref: string;
  url: string;
  width?: number;
  height?: number;
  terms: string;
  edition?: ExternalId;
  publisher?: string;
  // True once it's been checked. A stand-in isn't saved with a flag: hide it (hideCover).
  checkedReal?: boolean;
}

// The merged view of one book, as the pipeline saves it.
export interface BookInput {
  externalIds: ExternalId[];
  status: Exclude<BookStatus, "withdrawn">;
  title: Sourced<string>;
  authors: Array<{ name: string; source: ExternalId["source"]; externalId?: string }>;
  description?: Sourced<string>;
  firstPublishedYear?: Sourced<number>;
  originalTitle?: Sourced<string>;
  otherTitles?: Sourced<string[]>;
  originalLanguage?: Sourced<string>;
  category?: Sourced<BookCategory>;
  form?: Sourced<BookForm>;
  audience?: Sourced<BookAudience>;
  seriesName?: Sourced<string>;
  seriesPosition?: Sourced<number>;
  // Hidden fame signal (6.25): measured in evals, never shown to the model or a reader.
  editionCount?: Sourced<number>;
  labels: Array<{ kind: "subject" | "genre" | "mood"; name: string; source: BookSource }>;
  editions: EditionInput[];
  // Which edition stands for the book: its pages and cover are the ones used. Defaults to the first.
  defaultEdition?: ExternalId;
  cover?: CoverInput;
  // Set once a person or a check has decided this isn't the same book as a lookalike.
  notSameAs?: string[];
}

export interface TagSetInput {
  model: string;
  tagger: string;
  vocabulary: string;
  // The sources whose text the AI read. If a source is ever removed, tags made from it go too.
  madeFrom: Array<Exclude<BookSource, "ours">>;
  tags: BookTags;
}

export interface StoredTag {
  trait: "mood" | "pace" | "focus" | "style" | "ideas" | "ending";
  tag: string;
  // Moods only (6.32).
  strength?: "strong" | "clear" | "hint";
}

export interface BookRecord {
  id: string;
  status: BookStatus;
  title: string;
  authors: string[];
  description?: string;
  firstPublishedYear?: number;
  originalTitle?: string;
  otherTitles?: string[];
  originalLanguage?: string;
  category?: BookCategory;
  form?: BookForm;
  audience?: BookAudience;
  seriesName?: string;
  seriesPosition?: number;
  pages?: number;
  isbn13?: string;
  publisher?: string;
  subjects: string[];
  cover?: { url: string; source: BookSource; terms: string };
  summary?: string;
  tags: StoredTag[];
}

export interface BookStore {
  // Books by our own ID, in the order asked for. An old ID of a merged book finds the book it became.
  // Unknown and withdrawn books are left out.
  byIds(ids: string[]): Promise<BookRecord[]>;
}

export type SaveOutcome =
  | { outcome: "added" | "updated"; id: string }
  // Same title and author surname as a stored book, with no shared ID. Not saved: a check decides.
  | { outcome: "possible duplicate"; of: string[] }
  // Its outside IDs belong to more than one stored book. Not saved: they need merging first.
  | { outcome: "conflict"; between: string[] };

// What no source file could give back: every ID we've given out, which outside IDs it covers, what it
// was merged into, and the covers we decided never to show.
export type HiddenReason = "taken down" | "stand-in";
export interface PermanentRecord {
  ids: Array<{ id: string; mergedInto?: string }>;
  external: Array<ExternalId & { book: string }>;
  hiddenCovers: Array<{ source: ExternalId["source"]; ref: string; reason: HiddenReason }>;
}

export interface BookPipelineStore extends BookStore {
  // Saved with the pipeline's other files. A rebuild puts it back first, into an empty database, so
  // every book gets the ID readers' history knows and a hidden cover stays hidden.
  exportPermanent(): Promise<PermanentRecord>;
  restorePermanent(record: PermanentRecord): Promise<void>;
  // The kill switch: this cover disappears at once, from every book, for good.
  hideCover(source: ExternalId["source"], ref: string, reason: HiddenReason): Promise<void>;
  // A source's record as received (minus broken characters, which Postgres can't hold), so the merged view can always be rebuilt.
  saveSourceRecord(record: ExternalId & { data: unknown; fetchedAt: Date }): Promise<void>;
  saveBook(book: BookInput): Promise<SaveOutcome>;
  // A new set becomes the current one; earlier sets are kept, to compare or go back to.
  saveTags(bookId: string, set: TagSetInput): Promise<void>;
  // Two records turned out to be one book. The old ID keeps working, and the tags
  // move across if the book that stays has none. Save the kept book again to refresh its facts.
  mergeBooks(keep: string, gone: string): Promise<void>;
  // Takes a source out entirely: its records, facts, labels, editions and covers, and any tags made
  // from its text. A book whose title came from it is withdrawn until it's saved again from another
  // source; one that only lost some facts is marked for review. Save those
  // again before adding new books: until then, one that lost its author can't be recognised as a lookalike.
  removeSource(source: ExternalId["source"]): Promise<{ withdrawn: number; needReview: number }>;
}
