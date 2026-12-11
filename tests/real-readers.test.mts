// The real-reader check's selection rules (D3b plan, decision 3.19): who qualifies, where the
// profile ends and the hidden books begin, and that the profile can never see a hidden book's day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGoodreadsDate, RULES, splitReader, toRating, type Rating } from "../evals/real-readers/qualify";
import { accuracy, baselineAccuracy, donorFor, knownSplit, pairedDifference, pairPoint, PASS, permutationP, scramble, verdicts, type ReaderGrades } from "../evals/real-readers/score";
import { averageWithout, briefBooks, mentionsProfile, reputationVerdict, spearman, withinReaderSpearman } from "../evals/real-readers/diagnose";
import { buildBrief, hiddenCandidates, judgeSets, readerOrder, sameAuthor, sameWork, type BookMeta } from "../evals/real-readers/sample";

const day = (n: number) => Date.UTC(2016, 0, 1) + n * 86_400_000;
// A reader with 12 early ratings, then later 3 loved and 3 disliked.
const reader = (): Rating[] => [
  ...Array.from({ length: 12 }, (_, i): Rating => ({ bookId: `early${i}`, stars: 4, time: day(i) })),
  { bookId: "L1", stars: 5, time: day(20) },
  { bookId: "D1", stars: 1, time: day(21) },
  { bookId: "L2", stars: 5, time: day(22) },
  { bookId: "D2", stars: 2, time: day(23) },
  { bookId: "L3", stars: 5, time: day(24) },
  { bookId: "D3", stars: 2, time: day(25) },
];

test("a reader with 10+ earlier ratings, then 3 loved and 3 disliked, qualifies; the hidden books are the most recent", () => {
  const s = splitReader(reader(), RULES.main)!;
  assert.equal(s.profile.length, 12);
  assert.deepEqual(s.hidden.map((r) => r.bookId), ["L1", "D1", "L2", "D2", "L3", "D3"]);
  // Input order doesn't matter.
  assert.deepEqual(splitReader([...reader()].reverse(), RULES.main), s);
});

test("too few loved, disliked or earlier ratings doesn't qualify (planted shortfalls)", () => {
  assert.equal(splitReader(reader().filter((r) => r.bookId !== "D3"), RULES.main), null); // 2 disliked
  assert.equal(splitReader(reader().filter((r) => r.bookId !== "L3"), RULES.main), null); // 2 loved
  assert.equal(splitReader(reader().filter((r) => !["early0", "early1", "early2"].includes(r.bookId)), RULES.main), null); // 9 earlier
  // The fallbacks loosen exactly as the plan says.
  assert.ok(splitReader(reader().filter((r) => r.bookId !== "D3"), RULES.fallback1));
  const meh = reader().map((r) => (r.bookId === "D1" ? { ...r, stars: 3 } : r)).filter((r) => r.bookId !== "D3");
  assert.equal(splitReader(meh, RULES.fallback1), null); // only 1 disliked at 1–2★
  assert.ok(splitReader(meh, RULES.fallback2)); // a 3★ counts as disliked in fallback 2
});

test("books rated the same day never straddle the split, so the profile can't peek", () => {
  // early11 shares L1's day: it moves to the hidden side rather than leak into the profile.
  const r = reader().map((x) => (x.bookId === "early11" ? { ...x, time: day(20) } : x));
  const s = splitReader(r, RULES.main)!;
  assert.ok(s.hidden.some((x) => x.bookId === "early11"));
  const lastProfile = Math.max(...s.profile.map((x) => x.time));
  assert.ok(s.hidden.every((x) => x.time > lastProfile));
});

test("Goodreads dates and interaction lines are read correctly; unrated or undated lines are dropped", () => {
  assert.equal(parseGoodreadsDate("Sat Oct 07 00:00:00 -0700 2017"), Date.UTC(2017, 9, 7, 7));
  assert.ok(Number.isNaN(parseGoodreadsDate("")));
  assert.ok(Number.isNaN(parseGoodreadsDate("yesterday")));
  assert.deepEqual(toRating({ book_id: "42", rating: 5, read_at: "", date_added: "Mon Jan 02 10:00:00 +0000 2017" }), { bookId: "42", stars: 5, time: Date.UTC(2017, 0, 2, 10) });
  assert.equal(toRating({ book_id: "42", rating: 0, read_at: "Mon Jan 02 10:00:00 +0000 2017" }), null); // shelved, not rated
  assert.equal(toRating({ book_id: "42", rating: 4, read_at: "", date_added: "" }), null); // no date
});

// --- Scoring (score.ts) and sampling (sample.ts) ---------------------------------------------------

const perfect = (): ReaderGrades => ({ loved: ["excellent", "good", "excellent"], disliked: ["weak", "fail", "weak"] });
const backwards = (): ReaderGrades => ({ loved: ["weak", "fail", "weak"], disliked: ["excellent", "good", "excellent"] });
const flat = (): ReaderGrades => ({ loved: ["good", "good", "good"], disliked: ["good", "good", "good"] });

test("a pair scores 1 when the loved book is graded higher, ½ for a tie, 0 when lower; a missing grade isn't scored", () => {
  assert.equal(pairPoint("good", "weak"), 1);
  assert.equal(pairPoint("good", "good"), 0.5);
  assert.equal(pairPoint("weak", "excellent"), 0);
  assert.equal(pairPoint(null, "weak"), null);
});

test("a judge that sorts perfectly passes; one that grades everything the same scores 50% and misses (planted)", () => {
  const good = accuracy(Array.from({ length: 30 }, perfect));
  assert.equal(good.score, 1);
  assert.equal(verdicts(good, 0.5, null).rightReader, true);
  const same = accuracy(Array.from({ length: 30 }, flat));
  assert.equal(same.score, 0.5);
  assert.equal(same.ties, 90);
  assert.equal(verdicts(same, 0.5, null).rightReader, false);
  // Backwards gets 0%; too few readers gives no range and no verdict.
  assert.equal(accuracy(Array.from({ length: 30 }, backwards)).score, 0);
  const few = accuracy(Array.from({ length: 3 }, perfect));
  assert.equal(few.low, null);
  assert.equal(verdicts(few, 0.5, null).rightReader, null);
});

test("a score under 60% isn't a pass, even when it beats chance", () => {
  // 4 readers all right, 26 all tied: about 57% overall, under the mark.
  const mixed = [...Array.from({ length: 4 }, perfect), ...Array.from({ length: 26 }, flat)];
  const a = accuracy(mixed);
  assert.ok(a.score >= 0.55 && a.score < PASS.rightReader, `score ${a.score}`);
  assert.equal(verdicts(a, 0.5, null).rightReader, false);
});

test("the scramble test lands near 50% even for a perfect judge, so it would catch leaked labels", () => {
  const s = scramble(Array.from({ length: 30 }, perfect));
  assert.ok(s > 0.4 && s < 0.6, `scramble ${s}`);
  assert.equal(verdicts(accuracy(Array.from({ length: 30 }, perfect)), s, null).scramble, true);
  // A scorer that ignored the shuffle would keep 100%: outside the mark (planted).
  assert.equal(verdicts(accuracy(Array.from({ length: 30 }, perfect)), 1, null).scramble, false);
});

test("a judge that ignores the profile shows no personalization (planted)", () => {
  const same = Array.from({ length: 15 }, perfect);
  const r = verdicts(accuracy(same), 0.5, { right: accuracy(same), wrong: accuracy(same) });
  assert.equal(r.personalization, false); // equal isn't "above"
  const better = verdicts(accuracy(same), 0.5, { right: accuracy(same), wrong: accuracy(Array.from({ length: 15 }, flat)) });
  assert.equal(better.personalization, true);
  // The wrong-reader assignment never gives a reader their own profile.
  for (let i = 0; i < 15; i++) assert.notEqual(donorFor(i, 15), i);
});

test("lesser-known and well-known pairs are split at the median Goodreads rating count", () => {
  const s = knownSplit([
    { point: 1, lovedCount: 10, dislikedCount: 20 },
    { point: 0, lovedCount: 1000, dislikedCount: 2000 },
    { point: 0.5, lovedCount: 10, dislikedCount: 2000 },
  ]);
  assert.equal(s.lesserKnown.pairs, 1);
  assert.equal(s.lesserKnown.score, 1);
  assert.equal(s.wellKnown.pairs, 1);
  assert.equal(s.mixed.pairs, 1);
});

test("readers are drawn in a seeded order that doesn't depend on input order", () => {
  const ids = Array.from({ length: 50 }, (_, i) => `u${i}`);
  assert.deepEqual(readerOrder([...ids].reverse()), readerOrder(ids));
  assert.notDeepEqual(readerOrder(ids), [...ids].sort());
});

test("hidden candidates are only later 5★ and 1–2★ books, in a repeatable order per reader", () => {
  const s = splitReader([...reader(), { bookId: "M", stars: 3, time: day(26) }], RULES.main)!;
  const c = hiddenCandidates("someone", s);
  assert.deepEqual([...c.loved.map((r) => r.bookId)].sort(), ["L1", "L2", "L3"]);
  assert.deepEqual([...c.disliked.map((r) => r.bookId)].sort(), ["D1", "D2", "D3"]);
  assert.deepEqual(hiddenCandidates("someone", s), c);
});

test("the brief lists the most recent earlier books by kind and never a hidden book", () => {
  const s = splitReader(reader().map((r, i) => (i < 3 ? { ...r, stars: 5 } : i < 5 ? { ...r, stars: 1 } : r)), RULES.main)!;
  const meta = new Map<string, BookMeta>([...reader()].map((r) => [r.bookId, { title: `T-${r.bookId}`, author: "A", ratingsCount: 1, averageRating: 4 }]));
  const brief = buildBrief(s.profile, meta);
  assert.match(brief, /^This reader shared books/);
  assert.match(brief, /Loved \(5 stars\): T-early2 by A; T-early1 by A; T-early0 by A/);
  assert.match(brief, /Didn't like \(1–2 stars\): T-early4 by A; T-early3 by A/);
  for (const h of s.hidden) assert.ok(!brief.includes(`T-${h.bookId} `), `${h.bookId} is hidden`);
});

test("each reader's 6 books go to the judge in two mixed sets of 3, every book once", () => {
  const sets = judgeSets("someone", ["L1", "L2", "L3"], ["D1", "D2", "D3"]);
  assert.equal(sets.length, 2);
  assert.ok(sets.every((s) => s.length === 3));
  assert.deepEqual(sets.flat().map((s) => s.book).sort(), ["D1", "D2", "D3", "L1", "L2", "L3"]);
  assert.deepEqual(judgeSets("someone", ["L1", "L2", "L3"], ["D1", "D2", "D3"]), sets);
});

// --- Additions before the run (Dec 8, from the PR review) -----------------------------------------

test("a popularity baseline scores the same pairs by a number alone", () => {
  // Loved books always more popular: the baseline gets 100%, so a judge at 100% hasn't beaten it.
  const pop = Array.from({ length: 12 }, () => [1, 2, 3].map(() => ({ loved: 500, disliked: 50 })));
  assert.equal(baselineAccuracy(pop).score, 1);
  // Missing numbers are skipped; equal numbers tie at ½.
  assert.equal(baselineAccuracy([[{ loved: null, disliked: 5 }, { loved: 7, disliked: 7 }]]).score, 0.5);
});

test("the chance check: a perfect judge almost never ties with shuffled labels; a flat one always does (planted)", () => {
  const perfectSet = Array.from({ length: 30 }, perfect);
  assert.ok(permutationP(perfectSet, accuracy(perfectSet).score) < 0.01);
  const flatSet = Array.from({ length: 30 }, flat);
  assert.ok(permutationP(flatSet, accuracy(flatSet).score) > 0.9);
});

test("paired personalization: no difference gives a range that includes 0; a real gap shows (planted)", () => {
  const same = pairedDifference(Array.from({ length: 15 }, perfect), Array.from({ length: 15 }, perfect));
  assert.equal(same.diff, 0);
  assert.ok(same.low! <= 0 && same.high! >= 0);
  const gap = pairedDifference(Array.from({ length: 15 }, perfect), Array.from({ length: 15 }, flat));
  assert.equal(gap.diff, 0.5);
  assert.ok(gap.low! > 0);
  // A wrong-reader pair whose call failed is left out on both sides.
  const partial = pairedDifference([perfect()], [{ loved: [null, "good", "good"], disliked: ["weak", "good", "good"] }]);
  assert.equal(partial.diff, 0.5); // pairs 2 and 3: right 1+1 vs wrong ½+½
});

test("another edition of a profile book counts as the same work; same author is detected", () => {
  assert.ok(sameWork({ title: "The Big Sleep (Philip Marlowe, #1)", author: "Raymond Chandler" }, { title: "The Big Sleep", author: "raymond chandler" }));
  assert.ok(!sameWork({ title: "The Big Sleep", author: "Raymond Chandler" }, { title: "The Long Goodbye", author: "Raymond Chandler" }));
  assert.ok(sameAuthor("Tana French", "tana  french"));
  assert.ok(!sameAuthor("Tana French", "Louise Penny"));
});

// --- The diagnosis (diagnose.ts) ------------------------------------------------------------------

test("Spearman correlation: 1 in lockstep, -1 reversed, ties averaged, null without spread", () => {
  assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
  assert.ok(Math.abs(spearman([1, 2, 2, 3], [1, 2, 3, 4])! - 0.9487) < 0.001);
  assert.equal(spearman([1, 1, 1], [1, 2, 3]), null);
});

test("within-reader correlation ignores a reader being generous overall (planted)", () => {
  // Reader A grades everything high, reader B low; within each, grade falls as the signal rises.
  const groups = [{ x: [1, 2, 3], y: [3, 2, 1] }, { x: [100, 200, 300], y: [12, 11, 10] }];
  assert.equal(withinReaderSpearman(groups), -1);
});

test("a reason counts as using the profile only when it names a profile book or author", () => {
  const profile = briefBooks("This reader...\nLoved (5 stars): The Big Sleep by Raymond Chandler; It by Stephen King\nDidn't like (1–2 stars): Gone Girl by Gillian Flynn");
  assert.deepEqual(profile.map((p) => p.title), ["The Big Sleep", "It", "Gone Girl"]);
  assert.ok(mentionsProfile("Much like The Big Sleep, this is hard-boiled.", profile));
  assert.ok(mentionsProfile("A Chandler fan will enjoy the voice.", profile));
  assert.ok(!mentionsProfile("It is a widely praised thriller.", profile)); // "It" alone can't match
  assert.ok(!mentionsProfile("A well-reviewed procedural.", profile));
});

test("taking the reader's own rating out of a book's average removes their hint (worked example)", () => {
  // 20 ratings averaging 3.90, including this reader's 1★: the others average 4.05.
  assert.ok(Math.abs(averageWithout(3.9, 20, 1)! - 4.0526) < 0.001);
  // A 5★ from the reader on a book with 4 ratings averaging 4.5: the others average 4.33.
  assert.ok(Math.abs(averageWithout(4.5, 4, 5)! - 4.3333) < 0.001);
  // No one else's rating left: no fair average.
  assert.equal(averageWithout(5, 1, 5), null);
});

test("profile mentions match whole words only (review finding)", () => {
  const profile = [{ title: "Killing Floor", author: "Lee Child" }, { title: "Carrie", author: "Stephen King" }];
  assert.ok(!mentionsProfile("Its childhood trauma theme is making it ideal.", profile));
  assert.ok(mentionsProfile("Fans of Child's Reacher books will like it.", profile));
});

test("H5's verdict at exactly 5 points says 'on the line', whatever the rounding (review finding)", () => {
  assert.match(reputationVerdict(0.62, 0.67, 0.7), /within 5 points of fair reputation \(5 behind\): on the line\. 3 of D3b's 8-point gap was the hint\./);
  assert.match(reputationVerdict(0.55, 0.67, 0.7), /trails fair reputation by 12 points/);
  assert.match(reputationVerdict(0.75, 0.67, 0.7), /beats fair reputation by 8 points/);
});
