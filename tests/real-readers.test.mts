// The real-reader check's selection rules (D3b plan, decision 3.19): who qualifies, where the
// profile ends and the hidden books begin, and that the profile can never see a hidden book's day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGoodreadsDate, RULES, splitReader, toRating, type Rating } from "../evals/real-readers/qualify";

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
