// Diagnoses why the judge failed D3b's popularity and personalization checks (decision 3.22).
// Free: it reads the saved D3b grades and asks the judge only questions it has already answered,
// which come back from the remembered answers next to the data (capped at $0.05 in case one
// wasn't remembered). Uses the 30 test readers only; the reserve stays untouched.
//
//   MAX_USD=0.05 READERS_DATA=/workspaces/goodreads node --env-file=.env.local --import ./tests/support/resolve.mts evals/real-readers/diagnose.mts
//
// Prints one section per hypothesis (the measurement, the threshold set before reading, and the
// fix it points to), then writes every pair the judge got wrong, with its reasons, next to the data.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CatalogFacts } from "../judge/catalog";
import { StopScoringError } from "../judge/errors";
import { scoringLimit, spendSummary } from "../judge/spend";
import { averageWithout, briefBooks, FIXES, reputationVerdict, gradeValue, mentionsProfile, spearman, THRESHOLDS, withinReaderSpearman } from "./diagnose";
import { judgeSets } from "./sample";
import { accuracy, BASELINE_MARGIN, baselineAccuracy, GRADE_ORDER, type ReaderGrades } from "./score";
import { createReadStream } from "node:fs";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";

scoringLimit();
import { judgeCase, type Grade } from "../judge/judge";

const dir = (process.env.READERS_DATA || path.join(os.homedir(), "goodreads")).replace(/^~(?=$|\/)/, os.homedir());
process.env.EVAL_CACHE_DIR ||= path.join(dir, "cache");
const samplePath = path.join(dir, "real-readers-sample.json");
const resultsPath = path.join(dir, "real-readers-results-30.json");
for (const p of [samplePath, resultsPath]) if (!existsSync(p)) throw new Error(`Not found: ${p} (run the D3b steps first)`);

interface Book { bookId: string; title: string; author: string; ratingsCount: number; averageRating: number; sameAuthorAsProfile: boolean; facts: CatalogFacts }
interface Reader { id: string; brief: string; loved: Book[]; disliked: Book[] }
const readers = (JSON.parse(readFileSync(samplePath, "utf8")) as { test: Reader[] }).test.slice(0, 30);
const results = JSON.parse(readFileSync(resultsPath, "utf8")) as { grades: ReaderGrades[]; wrongGrades: ReaderGrades[]; wrong: number };
const NO_CHECKS = { hardRules: [], strong: [], weighed: [], nonObviousRequired: false };
const pct = (x: number) => `${(100 * x).toFixed(0)}%`;
const fmt = (r: number | null) => (r === null ? "n/a" : r.toFixed(2));

// The judge's reasons, from remembered answers (the same questions D3b asked).
type Graded = { kind: "loved" | "disliked"; index: number; grade: Grade; reason: string };
async function reasonsFor(reader: Reader, brief: string): Promise<Graded[]> {
  const out: Graded[] = [];
  for (const set of judgeSets(reader.id, reader.loved, reader.disliked)) {
    const score = await judgeCase({ brief, checks: NO_CHECKS, picks: set.map((s) => ({ title: s.book.title, author: s.book.author, card: "", facts: s.book.facts })) });
    set.forEach((s, i) => out.push({ kind: s.kind, index: s.index, grade: score.picks[i].relevance as Grade, reason: score.picks[i].relevanceReason }));
  }
  return out;
}

const reasons: Graded[][] = [];
try {
  for (const r of readers) reasons.push(await reasonsFor(r, r.brief));
} catch (err) {
  if (err instanceof StopScoringError) { console.error(`Stopped: ${err.message} (some answers weren't remembered)`); process.exit(1); }
  throw err;
}

// Every hidden book with its grade and signals.
const books = readers.flatMap((r, i) => [
  ...r.loved.map((b, k) => ({ reader: i, book: b, loved: true, grade: gradeValue(results.grades[i].loved[k]) })),
  ...r.disliked.map((b, k) => ({ reader: i, book: b, loved: false, grade: gradeValue(results.grades[i].disliked[k]) })),
]).filter((x) => x.grade !== null) as Array<{ reader: number; book: Book; loved: boolean; grade: number }>;

console.log(`\nJudge diagnosis (D3b test readers: ${readers.length}, ${books.length} graded books)\n`);

// H1: is the profile being used?
const nWrong = results.wrong ?? 15;
let changed = 0, compared = 0;
for (let i = 0; i < nWrong; i++) {
  const r = results.grades[i], w = results.wrongGrades[i];
  if (!w) continue;
  for (const kind of ["loved", "disliked"] as const) r[kind].forEach((g, k) => { if (g && w[kind][k]) { compared++; if (g !== w[kind][k]) changed++; } });
}
const changeRate = compared ? changed / compared : 0;
// Books by an author already in the profile are left out: naming their own author isn't evidence the profile was read.
const allReasons = reasons.flatMap((rs, i) => rs.map((g) => ({ ...g, reader: i }))).filter((g) => !readers[g.reader][g.kind][g.index].sameAuthorAsProfile);
const mentionRate = allReasons.filter((g) => mentionsProfile(g.reason, briefBooks(readers[g.reader].brief))).length / Math.max(1, allReasons.length);
const h1 = changeRate < THRESHOLDS.profileIgnoredBelow || mentionRate < THRESHOLDS.reasonsMentionProfileBelow;
console.log("H1. Does the judge use the reader's profile?");
console.log(`  Grades that changed when a stranger's profile was swapped in: ${pct(changeRate)} (${changed}/${compared}) · threshold: under ${pct(THRESHOLDS.profileIgnoredBelow)} means the profile barely matters`);
console.log(`  Reasons that mention a book or author from the profile: ${pct(mentionRate)} · threshold: under ${pct(THRESHOLDS.reasonsMentionProfileBelow)} means it isn't being read`);
console.log(`  → ${h1 ? `LIKELY A CAUSE. Fix to test: ${FIXES.profileIgnored}` : "Not the main cause."}\n`);

// H2: do grades follow the popularity numbers?
const groups = (f: (b: Book) => number | undefined) => readers.map((_, i) => {
  const mine = books.filter((x) => x.reader === i && f(x.book) !== undefined);
  return { x: mine.map((x) => f(x.book)!), y: mine.map((x) => x.grade) };
});
const signals: Record<string, (b: Book) => number | undefined> = {
  "Hardcover reader count (shown to the judge)": (b) => b.facts.hardcoverReaders,
  "Goodreads average rating (not shown)": (b) => (b.averageRating || undefined),
  "Goodreads rating count (not shown)": (b) => (b.ratingsCount || undefined),
};
console.log("H2. Do the judge's grades follow popularity? (correlation within each reader; 0 = none, 1 = lockstep)");
let h2 = false, h2Shown = false;
for (const [name, f] of Object.entries(signals)) {
  const within = withinReaderSpearman(groups(f));
  const loved = withinReaderSpearman(groups(f).map((g, i) => ({ x: g.x, y: books.filter((x) => x.reader === i && f(x.book) !== undefined).map((x) => (x.loved ? 1 : 0)) })));
  console.log(`  ${name}: with the judge's grade ${fmt(within)} · with what the reader actually loved ${fmt(loved)}${name.startsWith("Goodreads average") ? " (includes the reader's own rating; see H5)" : ""}`);
  if (within !== null && within >= THRESHOLDS.popularityCorrelation) { h2 = true; if (name.startsWith("Hardcover")) h2Shown = true; }
}
const labelCorr = withinReaderSpearman(readers.map((_, i) => {
  const mine = books.filter((x) => x.reader === i);
  return { x: mine.map((x) => (x.loved ? 1 : 0)), y: mine.map((x) => x.grade) };
}));
console.log(`  For comparison, the judge's grade with what the reader loved: ${fmt(labelCorr)}`);
console.log(`  → ${h2 ? `LIKELY A CAUSE${h2Shown ? " (the number it's shown)" : " (reputation it knows, not the number shown)"}. Fix to test: ${h2Shown ? FIXES.popularity : FIXES.reputation}` : "Not the main cause."}\n`);

// H3: when the judge picks a side, does it side with reputation or with the reader?
let decided = 0, withLabel = 0, withReputation = 0;
readers.forEach((r, i) => r.loved.forEach((lb, k) => {
  const a = gradeValue(results.grades[i].loved[k]), b = gradeValue(results.grades[i].disliked[k]);
  const db = r.disliked[k];
  if (a === null || b === null || a === b || !lb.averageRating || !db.averageRating || lb.averageRating === db.averageRating) return;
  decided++;
  if (a > b) withLabel++;
  if ((a > b) === (lb.averageRating > db.averageRating)) withReputation++;
}));
const h3 = decided > 0 && (withReputation - withLabel) / decided >= THRESHOLDS.reputationOverReader;
console.log("H3. On pairs the judge separated, whom does it side with?");
console.log(`  With the reader (loved book graded higher): ${decided ? pct(withLabel / decided) : "–"} · with reputation (higher Goodreads rating graded higher): ${decided ? pct(withReputation / decided) : "–"} (${decided} pairs)`);
console.log(`  → ${h3 ? `LIKELY A CAUSE. Fix to test: ${FIXES.reputation}` : "Not the main cause on its own."}\n`);

// H4: is the grade scale too coarse?
const pairs = readers.flatMap((_, i) => results.grades[i].loved.map((g, k) => [g, results.grades[i].disliked[k]] as const)).filter(([a, b]) => a && b);
const ties = pairs.filter(([a, b]) => a === b);
const dist = (gs: Array<Grade | null>) => GRADE_ORDER.map((g) => `${g} ${gs.filter((x) => x === g).length}`).join(", ");
const h4 = ties.length / Math.max(1, pairs.length) >= THRESHOLDS.tiesAtLeast;
console.log("H4. Is the grade scale too coarse?");
console.log(`  Ties: ${ties.length}/${pairs.length} (${pct(ties.length / Math.max(1, pairs.length))}) · tied at: ${dist(ties.map(([a]) => a))}`);
console.log(`  All grades, loved books: ${dist(results.grades.flatMap((g) => g.loved))} · disliked books: ${dist(results.grades.flatMap((g) => g.disliked))}`);
console.log(`  → ${h4 ? `LIKELY A CAUSE. Fix to test: ${FIXES.coarse}` : "Not the main cause."}\n`);

// H5: a fair reputation baseline. The reader's own rating is part of each book's Goodreads average,
// so it's taken out before the "higher average = loved" guess is scored.
console.log("H5. Does the judge trail reputation once the reader's own rating is taken out?");
const wanted = new Map<string, Set<string>>(readers.map((r) => [r.id, new Set([...r.loved, ...r.disliked].map((b) => b.bookId))]));
const own = new Map<string, number>(); // `${reader}:${book}` → stars
const interactions = path.join(dir, "goodreads_interactions_mystery_thriller_crime.json.gz");
if (existsSync(interactions)) {
  console.log("  (reading the ratings file to find each reader's own rating, about a minute…)");
  for await (const line of createInterface({ input: createReadStream(interactions).pipe(createGunzip()), crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    const rec = JSON.parse(line) as { user_id?: string; book_id?: string; rating?: number };
    if (rec.user_id && rec.book_id && wanted.get(rec.user_id)?.has(rec.book_id)) own.set(`${rec.user_id}:${rec.book_id}`, Number(rec.rating));
  }
  const fair = (r: Reader, b: Book) => {
    const stars = own.get(`${r.id}:${b.bookId}`);
    return stars ? averageWithout(b.averageRating, b.ratingsCount, stars) : null;
  };
  const withOwn = baselineAccuracy(readers.map((r) => r.loved.map((b, k) => ({ loved: b.averageRating || null, disliked: r.disliked[k].averageRating || null }))));
  const without = baselineAccuracy(readers.map((r) => r.loved.map((b, k) => ({ loved: fair(r, b), disliked: fair(r, r.disliked[k]) }))));
  const judge = accuracy(results.grades).score;
  console.log(`  Found the reader's own rating for ${own.size} of ${readers.length * 6} hidden books`);
  console.log(`  Goodreads average, as in D3b: ${pct(withOwn.score)} · with the reader's own rating taken out: ${pct(without.score)} (${without.pairs} pairs) · the judge: ${pct(judge)}`);
  console.log(`  → ${reputationVerdict(judge, without.score, withOwn.score, BASELINE_MARGIN)}\n`);
} else {
  console.log("  Skipped: the ratings file isn't in READERS_DATA.\n");
}

// The pairs it got wrong, with both reasons, for reading (written next to the data, not printed in full).
const misses = readers.flatMap((r, i) => r.loved.map((lb, k) => {
  const a = results.grades[i].loved[k], b = results.grades[i].disliked[k];
  if (!a || !b || gradeValue(a)! >= gradeValue(b)!) return null;
  const why = (kind: "loved" | "disliked") => reasons[i].find((g) => g.kind === kind && g.index === k)?.reason ?? "";
  return { reader: i + 1, brief: r.brief, loved: { title: lb.title, author: lb.author, grade: a, reason: why("loved") }, disliked: { title: r.disliked[k].title, author: r.disliked[k].author, grade: b, reason: why("disliked") } };
})).filter(Boolean);
writeFileSync(path.join(dir, "judge-diagnosis-misses.json"), JSON.stringify(misses, null, 2));
console.log(`Pairs the judge got backwards: ${misses.length}. Two examples (all in judge-diagnosis-misses.json, next to the data):`);
for (const m of misses.slice(0, 2)) {
  console.log(`  Reader ${m!.reader}: loved "${m!.loved.title}" (judged ${m!.loved.grade}): ${m!.loved.reason.slice(0, 220)}`);
  console.log(`            disliked "${m!.disliked.title}" (judged ${m!.disliked.grade}): ${m!.disliked.reason.slice(0, 220)}`);
}
console.log(`\nLikely causes: ${[h1 && "profile not used (H1)", h2 && "popularity (H2)", h3 && "reputation over reader (H3)", h4 && "coarse scale (H4)"].filter(Boolean).join(" · ") || "none past its threshold"}`);
console.log(`Spend: ${spendSummary()} (should be $0.00: all answers remembered)`);
