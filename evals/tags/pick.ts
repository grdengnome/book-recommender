// Chooses the tag trial's 80 sample books (plan: docs/quality/tag-vocabulary-plan.md): the owner's
// 10, plus 70 drawn from a fixed seed so that lesser-known books, nonfiction, thin descriptions and
// every mood family are all represented. Pure code: no lookups, no model calls.
import { isThin } from "@/lib/tags/tagBook";
import { familyOf, tagsFor, VOCABULARY } from "@/lib/tags/vocabulary";
import hints from "./genre-hints.json" with { type: "json" };

export type Split = "key" | "practice" | "review" | "sealed" | "other";
export type Band = "known" | "lesser";

export interface Candidate {
  id: number;
  title: string;
  author: string;
  description: string;
  genres: string[];
  moods: string[];
  readers: number;
}

export interface SampleBook extends Candidate {
  split: Split;
  band: Band;
  subjects: string[];
}

// Hardcover reader counts, not Open Library editions: editions make modern bestsellers look obscure
// (question core audit, Oct 22). Books in between belong to neither group and aren't drawn.
export const BANDS: Record<Band, { min: number; max: number }> = { known: { min: 1000, max: 10_000_000 }, lesser: { min: 5, max: 200 } };
// Books drawn per band and split. With the owner's 10 (mostly known), the 80 come out about half and half.
export const DRAW: Record<Band, Record<Exclude<Split, "key">, number>> = {
  known: { practice: 8, review: 10, sealed: 10, other: 2 },
  lesser: { practice: 12, review: 10, sealed: 10, other: 8 },
};
export const TARGETS = { nonfiction: 18, thin: 20, youngAdult: 4, perFamily: 6 };
const MIN_WORDS = 15;

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const has = (genres: string[], re: RegExp) => genres.some((g) => re.test(g));
const NONFICTION = /non-?fiction|history|biograph|memoir|science(?! fiction)|essays|nature|true crime|politic|travel|philosophy|psychology/i;
// "Historical fiction" and "fantasy" settle it as fiction whatever else a book is filed under.
const FICTION = /(?<!non-?)(?<!non )fiction|fantasy|romance|thriller|horror/i;
export const isNonfiction = (b: Pick<Candidate, "genres">) => has(b.genres, NONFICTION) && !has(b.genres, FICTION);
export const isYoungAdult = (b: Pick<Candidate, "genres">) => has(b.genres, /young adult|\bya\b|\bteen/i);

// The starter set's allow-list, as far as a trial needs it (6.28): no children's books, other
// formats, reference works or explicit titles.
const LEFT_OUT = /child|juvenile|picture book|middle grade|poetry|comics|graphic novel|manga|drama|plays|cook|food & drink|self[- ]help|reference|textbook|computers|religio|bible|christian|erotic|harem|business|education|study aids|games|crafts|music/i;
const LEFT_OUT_TITLE = /box(ed)? set|omnibus|\bsummary\b|study guide|workbook|colou?ring|journal\b|\bvol(ume|\.)? ?\d|sampler|\brecipes?\b|cookbook|\bhandbook\b|\bbooks? \d+ ?[-–] ?\d+/i;
const COMMON = /\b(the|and|of|a|to|in|is|her|his|with|for|that)\b/gi;
export function looksEnglish(text: string): boolean {
  const words = text.split(/\s+/).filter(Boolean).length;
  return words > 0 && (text.match(COMMON)?.length ?? 0) / words > 0.15;
}
export const isUsable = (b: Candidate) =>
  !!b.title.trim() && !!b.author.trim() &&
  b.description.split(/\s+/).filter(Boolean).length >= MIN_WORDS &&
  looksEnglish(b.description) && !has(b.genres, LEFT_OUT) && !LEFT_OUT_TITLE.test(b.title);

// The mood families a book is likely to suit, from its Hardcover genres and moods. Only for
// spreading the sample: the tagger never sees this.
export function likelyFamilies(b: Pick<Candidate, "genres" | "moods">): string[] {
  const out = new Set<string>();
  for (const g of b.genres) {
    const exact = (hints.genres as Record<string, string>)[g.toLowerCase()];
    if (exact) out.add(exact);
  }
  for (const m of b.moods) for (const t of tagsFor(m)) if (t.trait === "mood") out.add(familyOf(t.tag)!);
  return [...out];
}

// Swaps books out of a drawn sample without touching the rest: each is replaced by one from the same
// reader group, nonfiction or not, with a thin description or not, sharing a likely mood family where
// one exists. It takes the same place (split), and no author appears twice.
export function replaceBooks(kept: Array<Candidate & { split: Split; band: Band }>, out: Array<Candidate & { split: Split; band: Band }>, candidates: Candidate[], seed: number): Array<Candidate & { split: Split; band: Band }> {
  const ids = new Set([...kept, ...out].map((b) => b.id));
  const authors = new Set([...kept, ...out].map((b) => b.author.toLowerCase()));
  const pool = shuffle(candidates.filter(isUsable), rng(seed));
  return out.map((gone) => {
    const fits = pool.filter((b) => !ids.has(b.id) && !authors.has(b.author.toLowerCase()) && b.readers >= BANDS[gone.band].min && b.readers <= BANDS[gone.band].max && isThin(b.description) === isThin(gone.description) && isNonfiction(b) === isNonfiction(gone));
    const families = likelyFamilies(gone);
    const pick = fits.find((b) => likelyFamilies(b).some((f) => families.includes(f))) ?? fits[0];
    if (!pick) throw new Error(`No replacement of the same kind for "${gone.title}". Raise WINDOWS and run again.`);
    ids.add(pick.id);
    authors.add(pick.author.toLowerCase());
    return { ...pick, split: gone.split, band: gone.band };
  });
}

const SPLITS = ["practice", "review", "sealed", "other"] as const;

export function pickSample(candidates: Candidate[], seed: number): { books: Array<Candidate & { split: Split; band: Band }>; report: string[] } {
  const random = rng(seed);
  const seen = new Set<string>();
  const authors = new Set<string>();
  const pool = shuffle(candidates.filter(isUsable), random).filter((b) => {
    const k = `${b.title.toLowerCase()}|${b.author.toLowerCase()}`;
    return !seen.has(k) && !!seen.add(k);
  });
  const need = { nonfiction: TARGETS.nonfiction, thin: TARGETS.thin, youngAdult: TARGETS.youngAdult };
  const families = new Map(VOCABULARY.families.map((f) => [f, 0]));
  const chosen: Array<Candidate & { band: Band }> = [];
  const quota = Object.fromEntries((["known", "lesser"] as const).map((b) => [b, SPLITS.reduce((n, s) => n + DRAW[b][s], 0)])) as Record<Band, number>;
  const bandOf = (b: Candidate): Band | undefined => (["known", "lesser"] as const).find((k) => b.readers >= BANDS[k].min && b.readers <= BANDS[k].max);
  const left = { ...quota };
  while (left.known + left.lesser > 0) {
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const b = pool[i];
      const band = bandOf(b);
      if (!band || !left[band] || authors.has(b.author.toLowerCase())) continue;
      // Points for filling what's still short; a small cost once a target is met, so it isn't overshot.
      let score = 0;
      const point = (is: boolean, n: number) => (is ? (n > 0 ? 2 : -2) : 0);
      score += point(isNonfiction(b), need.nonfiction) + point(isThin(b.description), need.thin) + point(isYoungAdult(b), need.youngAdult);
      const fams = likelyFamilies(b);
      for (const f of fams) score += families.get(f)! < TARGETS.perFamily ? 1.5 / fams.length : 0;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) throw new Error(`Not enough usable books: still short of ${left.known} well-known and ${left.lesser} lesser-known. Raise WINDOWS and run again.`);
    const [b] = pool.splice(best, 1);
    const band = bandOf(b)!;
    left[band]--;
    authors.add(b.author.toLowerCase());
    if (isNonfiction(b)) need.nonfiction--;
    if (isThin(b.description)) need.thin--;
    if (isYoungAdult(b)) need.youngAdult--;
    for (const f of likelyFamilies(b)) families.set(f, families.get(f)! + 1);
    chosen.push({ ...b, band });
  }
  // Deal each band out like cards, similar books in a row, so the review and sealed sets end up alike.
  const books = (["known", "lesser"] as const).flatMap((band) => {
    const room = { ...DRAW[band] };
    const kind = (b: Candidate) => `${isNonfiction(b)}${isThin(b.description)}`;
    const deck = chosen.filter((b) => b.band === band).sort((a, b) => kind(a).localeCompare(kind(b)));
    let turn = 0;
    return deck.map((b) => {
      while (!room[SPLITS[turn % SPLITS.length]]) turn++;
      const split = SPLITS[turn++ % SPLITS.length];
      room[split]--;
      return { ...b, split };
    });
  });
  const count = (f: (b: Candidate) => boolean) => books.filter(f).length;
  const short = [...families].filter(([, n]) => n < TARGETS.perFamily);
  return {
    books,
    report: [
      `Drawn: ${books.length} books (${count((b) => b.readers >= BANDS.known.min)} well known, ${count((b) => b.readers <= BANDS.lesser.max)} lesser known)`,
      `Nonfiction ${count(isNonfiction)} (aim ${TARGETS.nonfiction}), thin descriptions ${count((b) => isThin(b.description))} (aim ${TARGETS.thin}), young adult ${count(isYoungAdult)} (aim ${TARGETS.youngAdult})`,
      short.length ? `Families short of ${TARGETS.perFamily} likely books: ${short.map(([f, n]) => `${f} (${n})`).join(", ")}` : `Every mood family has at least ${TARGETS.perFamily} likely books`,
    ],
  };
}
