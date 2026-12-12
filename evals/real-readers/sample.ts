// Sampling for the real-reader check (D3b plan; decision 3.19): the seeded reader order, which
// hidden books each reader contributes, and the profile brief the judge reads. Pure functions.
import { seeded } from "../judge/compare";
import type { Rating, Split } from "./qualify";

export const SEED = 20261208;
export const TEST_READERS = 30;
export const RESERVE_READERS = 30;
export const PAIRS = 3;
// The bake-off's confirmation uses every loved/disliked pair a reserve reader has, up to this many
// (docs/quality/judge-bakeoff-plan.md); a reader still needs at least PAIRS.
export const MAX_PAIRS = 6;
// How much of the profile the brief shows: the most recent of each kind (decided with the code,
// before any grading).
export const BRIEF = { loved: 8, liked: 4, disliked: 4 };

// A small, stable string hash (FNV-1a), so each reader gets their own repeatable shuffle.
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function shuffled<T>(xs: T[], seed: number): T[] {
  const out = [...xs];
  const rand = seeded(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// The order readers are drawn in: the same whatever order they arrive in.
export const readerOrder = (ids: string[], seed = SEED) => shuffled([...new Set(ids)].sort(), seed);

// A reader's hidden candidates, in the order they're tried: loved (5★) and disliked (1–2★),
// each in a seeded order. Books not found in the catalog are skipped and the next one is tried.
export function hiddenCandidates(readerId: string, split: Split, dislikedMax = 2): { loved: Rating[]; disliked: Rating[] } {
  const seed = (SEED ^ hash(readerId)) >>> 0;
  return {
    loved: shuffled(split.hidden.filter((r) => r.stars === 5), seed),
    disliked: shuffled(split.hidden.filter((r) => r.stars <= dislikedMax), seed + 1),
  };
}

export interface BookMeta {
  title: string;
  author: string;
  ratingsCount: number; // this edition's Goodreads rating count (the UCSD books file is per edition)
  averageRating: number; // this edition's Goodreads average rating
}

// A hidden book that is really a profile book (another edition of the same title by the same
// author) would tell the judge the answer, so it's skipped (plan addition, Dec 8).
export function sameWork(a: { title: string; author: string }, b: { title: string; author: string }): boolean {
  const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  return norm(a.title) === norm(b.title) && norm(a.author) === norm(b.author);
}

export const sameAuthor = (a: string, b: string) => sameWork({ title: "", author: a }, { title: "", author: b });

// The judge's brief for a reader: their most recent earlier books by kind. Titles are catalog
// text, written as data. Books without a title are left out.
export function buildBrief(profile: Rating[], meta: Map<string, BookMeta>): string {
  const recent = [...profile].sort((a, b) => b.time - a.time);
  const list = (stars: (s: number) => boolean, n: number) =>
    recent.filter((r) => stars(r.stars) && meta.has(r.bookId)).slice(0, n).map((r) => {
      const m = meta.get(r.bookId)!;
      return `${m.title} by ${m.author}`;
    });
  const loved = list((s) => s === 5, BRIEF.loved);
  const liked = list((s) => s === 4, BRIEF.liked);
  const disliked = list((s) => s <= 2, BRIEF.disliked);
  return [
    "This reader shared books they have read and rated, most recent first. They want their next book.",
    loved.length ? `Loved (5 stars): ${loved.join("; ")}` : "",
    liked.length ? `Liked (4 stars): ${liked.join("; ")}` : "",
    disliked.length ? `Didn't like (1–2 stars): ${disliked.join("; ")}` : "",
  ].filter(Boolean).join("\n");
}

// The judge calls per reader: the hidden books, shuffled so loved and disliked mix, in sets of 3
// (the judge grades three picks at a time, as with engine picks; a last set may be smaller).
// With 3 loved and 3 disliked this is the same two sets as D3b, so its remembered answers still apply.
export function judgeSets<T>(readerId: string, loved: T[], disliked: T[]): Array<Array<{ book: T; kind: "loved" | "disliked"; index: number }>> {
  const all = [...loved.map((book, index) => ({ book, kind: "loved" as const, index })), ...disliked.map((book, index) => ({ book, kind: "disliked" as const, index }))];
  const mixed = shuffled(all, (SEED ^ hash(`${readerId}:sets`)) >>> 0);
  const sets: (typeof mixed)[] = [];
  for (let i = 0; i < mixed.length; i += 3) sets.push(mixed.slice(i, i + 3));
  return sets;
}
