// Diagnosis of the judge's D3b result (pure functions; evals/real-readers/diagnose.mts runs them).
//
// D3b found the judge beats chance but not popularity, and doesn't personalize. Before trying
// fixes, each likely cause gets a measurement and a threshold, set here before the data is read,
// and points to the fix it would call for. Only the 30 test readers are used; the 30 reserve
// readers stay untouched for the retest.
import { GRADE_ORDER } from "./score";
import type { Grade } from "../judge/judge";

export const gradeValue = (g: Grade | null) => (g === null ? null : GRADE_ORDER.indexOf(g));

// Spearman rank correlation (ties get average ranks). null when either side has no spread.
export function spearman(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 3) return null;
  const rank = (v: number[]) => {
    const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
    const r = new Array<number>(v.length);
    for (let i = 0; i < idx.length; ) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return r;
  };
  const a = rank(xs), b = rank(ys);
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const ma = mean(a), mb = mean(b);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : null;
}

// Within-reader version: each reader's values are ranked and centred within that reader first, so
// a generous or harsh reader, or one who reads only bestsellers, doesn't count as "popularity",
// and readers with large numbers don't drown out the rest. Then one correlation over all readers.
export function withinReaderSpearman(groups: Array<{ x: number[]; y: number[] }>): number | null {
  const xs: number[] = [], ys: number[] = [];
  const centredRanks = (v: number[]) => {
    const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
    const r = new Array<number>(v.length);
    for (let i = 0; i < idx.length; ) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2;
      i = j + 1;
    }
    const m = r.reduce((a, b) => a + b, 0) / r.length;
    return r.map((x) => x - m);
  };
  for (const g of groups) {
    if (g.x.length < 2) continue;
    xs.push(...centredRanks(g.x));
    ys.push(...centredRanks(g.y));
  }
  if (xs.length < 3) return null;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < xs.length; i++) { num += xs[i] * ys[i]; dx += xs[i] ** 2; dy += ys[i] ** 2; }
  return dx && dy ? num / Math.sqrt(dx * dy) : null;
}

// The thresholds, written before the data is read, and what each finding points to.
export const THRESHOLDS = {
  // H1: the profile barely matters if swapping in a stranger's profile changes under this share of grades.
  profileIgnoredBelow: 0.2,
  // H1b: reasons that never mention anything from the profile suggest it isn't being read.
  reasonsMentionProfileBelow: 0.3,
  // H2: grades follow popularity if the within-reader correlation with a popularity signal is at least this.
  popularityCorrelation: 0.3,
  // H3: on pairs the judge separated, it sides with reputation over the reader if it agrees with the
  // higher-rated book more often than with the loved book, by at least this margin.
  reputationOverReader: 0.1,
  // H4: the scale is too coarse if at least this share of pairs tie.
  tiesAtLeast: 0.25,
};

export const FIXES = {
  profileIgnored: "Make the profile the centre of the task: put the reader's books first, ask the judge to name which profile books a pick resembles before grading, or judge pairs (\"which of these two fits this reader better?\").",
  popularity: "Hide the popularity numbers (Hardcover reader count) from the relevance grade; keep them only for the non-obvious grade that needs them.",
  reputation: "Tell the judge reputation isn't fit, and test pairwise judging, which forces a choice between two books for this reader instead of an absolute quality grade.",
  coarse: "Use pairwise judging, or a finer scale (for example 1–10), so close books don't tie.",
};

// Did the judge's reason refer to the reader's profile? A profile title or author named in the
// reason counts (case-insensitive, titles of 2+ words or 8+ letters, so "It" or "Us" can't match by accident).
export function mentionsProfile(reason: string, profile: Array<{ title: string; author: string }>): boolean {
  const r = reason.toLowerCase();
  return profile.some((p) => {
    const t = p.title.toLowerCase().trim();
    const lastName = p.author.toLowerCase().trim().split(/\s+/).pop() ?? "";
    // Whole words only, so "King" can't match "making" or "Child" match "childhood".
    const word = (w: string) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(r);
    const titleHit = (t.split(/\s+/).length >= 2 || t.length >= 8) && word(t);
    const authorHit = lastName.length >= 4 && word(lastName);
    return titleHit || authorHit;
  });
}

// Parses the brief back into its books ("Title by Author; ...") for the mention check.
export function briefBooks(brief: string): Array<{ title: string; author: string }> {
  return brief.split("\n").filter((l) => /^(Loved|Liked|Didn't like)/.test(l)).flatMap((l) =>
    l.slice(l.indexOf(":") + 1).split(";").map((s) => s.trim()).filter(Boolean).map((s) => {
      const at = s.lastIndexOf(" by ");
      return at > 0 ? { title: s.slice(0, at), author: s.slice(at + 4) } : { title: s, author: "" };
    }));
}

// A book's Goodreads average with this reader's own rating taken out ("leave one out"). The
// average includes the reader's own 5★ or 1★, which hands the reputation baseline a hint about
// the answer, most for books with few ratings. null when there's no one else's rating to keep.
// Assumes the reader's rating is counted in this edition's average (the data is per edition).
// H5's verdict, in whole points so floating-point error can't tip a gap of exactly 5.
export function reputationVerdict(judge: number, fair: number, original: number, margin = 0.05): string {
  const pts = (x: number) => Math.round(100 * x);
  const gap = pts(fair) - pts(judge), hint = pts(original) - pts(fair), m = pts(margin);
  if (-gap > m) return `The judge beats fair reputation by ${-gap} points.`;
  if (gap > m) return `The judge still trails fair reputation by ${gap} points: a real gap (${hint} of D3b's ${hint + gap} points were the hint).`;
  return `The judge is within ${m} points of fair reputation (${gap >= 0 ? `${gap} behind` : `${-gap} ahead`}): on the line. ${hint} of D3b's ${hint + Math.max(gap, 0)}-point gap was the hint.`;
}

export function averageWithout(average: number, count: number, own: number): number | null {
  if (!(count > 1) || !(average > 0)) return null;
  return (average * count - own) / (count - 1);
}
