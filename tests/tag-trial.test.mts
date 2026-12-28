// The tag trial (plan: docs/quality/tag-vocabulary-plan.md; decision 6.31): the sample is balanced
// and repeatable, the review page never says whose word is whose, and Gate 1 is scored as agreed.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import { isThin, tagBook } from "@/lib/tags/tagBook";
import { CANT_TELL, familyOf, VOCABULARY } from "@/lib/tags/vocabulary";
import { PLANTED, safeName, type RunFile } from "../evals/tags/files";
import { DRAW, isNonfiction, isUsable, likelyFamilies, looksEnglish, pickSample, replaceBooks, rng, TARGETS, type Candidate, type SampleBook } from "../evals/tags/pick";
import { agreement, brokenRules, compareKey, mostUsed, perBand, scoreReview, shareRange, type Mark, type ReviewAnswers } from "../evals/tags/report";
import { buildAnswerKey, buildReview, extraWords, renderPage, WARM_UPS } from "../evals/tags/sheet";

const GENRES = [["Romance", "Fiction"], ["Horror", "Fiction"], ["Thriller", "Fiction"], ["Fantasy"], ["History", "Nonfiction"], ["Humor", "Fiction"], ["Memoir", "Nonfiction"], ["Science Fiction"], ["Cozy", "Fiction"], ["Literary", "Fiction"], ["Crime", "Fiction"], ["Young Adult", "Fantasy"]];
const candidates = (n: number): Candidate[] => Array.from({ length: n }, (_, i) => ({
  id: i + 1, title: `Book ${i}x`, author: `Author ${i}`, genres: GENRES[i % GENRES.length], moods: i % 5 ? [] : ["dark", "reflective"], readers: i % 2 ? 5000 : 40,
  description: "The story of a town and the people in it. ".repeat(i % 3 ? 7 : 3),
}));

test("the draw is repeatable and fills its quotas", () => {
  const a = pickSample(candidates(600), 1).books;
  assert.deepEqual(a, pickSample(candidates(600), 1).books);
  assert.notDeepEqual(a.map((b) => b.id), pickSample(candidates(600), 2).books.map((b) => b.id));
  for (const band of ["known", "lesser"] as const) for (const [split, n] of Object.entries(DRAW[band])) assert.equal(a.filter((b) => b.band === band && b.split === split).length, n, `${band} ${split}`);
  assert.equal(new Set(a.map((b) => b.id)).size, 70);
  assert.ok(Math.abs(a.filter(isNonfiction).length - TARGETS.nonfiction) <= 2);
  assert.ok(Math.abs(a.filter((b) => isThin(b.description)).length - TARGETS.thin) <= 2);
  assert.throws(() => pickSample(candidates(60), 1), /WINDOWS/);
});

test("swapping a few books keeps the rest, and each new one is the same kind in the same place", () => {
  const all = candidates(600);
  const before = pickSample(all, 1).books;
  const out = [before[0], before[35], before.find((b) => isNonfiction(b) && b.split === "review")!];
  const kept = before.filter((b) => !out.includes(b));
  const fresh = replaceBooks(kept, out, all, 1);
  assert.deepEqual(fresh.map((b) => [b.split, b.band, isNonfiction(b), isThin(b.description)]), out.map((b) => [b.split, b.band, isNonfiction(b), isThin(b.description)]));
  for (const [i, b] of fresh.entries()) assert.ok(likelyFamilies(b).some((f) => likelyFamilies(out[i]).includes(f)) || !likelyFamilies(out[i]).length);
  const everyone = [...kept, ...fresh];
  assert.equal(new Set(everyone.map((b) => b.id)).size, before.length);
  assert.equal(new Set(everyone.map((b) => b.author)).size, before.length);
  assert.ok(!fresh.some((b) => out.some((o) => o.id === b.id)));
  assert.throws(() => replaceBooks(kept, out, [], 1), /No replacement/);
});

test("the owner's own books stay out of the famous-against-lesser-known comparison", () => {
  const own = sample.slice(0, 4).map((b) => ({ ...b, split: "key" as const }));
  const bands = perBand(runOf("main", [...own, ...sample.slice(4, 10)]), [...own, ...sample.slice(4)]);
  assert.equal(bands.known.books + bands.lesser.books, 6);
});

test("children's books, other formats, sets and other languages aren't drawn", () => {
  const ok = candidates(2)[1];
  assert.ok(isUsable(ok));
  for (const bad of [{ genres: ["Juvenile Fiction"] }, { genres: ["Manga"] }, { title: "The Complete Box Set" }, { title: "Suppers: Recipes for Two" }, { author: "" }, { description: "Too short." }, { description: "Une femme retourne dans son village natal après vingt ans et découvre que rien ne correspond à ses souvenirs." }]) assert.ok(!isUsable({ ...ok, ...bad }), JSON.stringify(bad));
  assert.ok(looksEnglish("A woman returns to the village of her birth."));
  assert.ok(!isNonfiction({ genres: ["Historical Fiction", "History"] }));
  assert.ok(isNonfiction({ genres: ["Non-Fiction", "Science"] }));
});

const sample = pickSample(candidates(600), 1).books.map((b): SampleBook => ({ ...b, subjects: [] }));
const FAMILY_WORDS = VOCABULARY.families.map((f) => VOCABULARY.moods.filter((m) => m.family === f).map((m) => m.tag));
const runOf = (name: string, books: SampleBook[], shift = 0): RunFile => ({
  name, which: "test", vocabulary: "v", tagger: "t", instructions: "abc", model: "m", names: "hidden",
  books: books.map((b, i) => ({ id: String(b.id), tags: { moods: [0, 1, 2, 3].map((k) => ({ tag: FAMILY_WORDS[(i + k + shift) % FAMILY_WORDS.length][0], strength: "clear" as const })), traits: { pace: "slow", focus: CANT_TELL, style: CANT_TELL, ideas: "think", ending: CANT_TELL }, noTagFits: [], summary: "S.", thin: false, outsideList: [] } })),
});
const main = runOf("main", sample.filter((b) => b.split !== "practice"));
const firstOf = (c: ReturnType<typeof extraWords>) => Object.fromEntries(Object.entries(c).map(([id, w]) => [id, { planted: w.wrong[0] }]));
const reviewBooks = sample.filter((b) => b.split === "review");
const wrong = firstOf(extraWords(reviewBooks, [main], 1));
const { page, key } = buildReview("review-1", sample, main, runOf("practice", sample.filter((b) => b.split === "practice")), "review", 1, wrong);

test("the review page holds 20 books plus a warm-up, and nothing that says whose word is whose", () => {
  assert.equal(page.books.length, 20 + WARM_UPS);
  assert.equal(page.books.filter((b) => b.warmUp).length, WARM_UPS);
  assert.doesNotMatch(JSON.stringify(page), /\b(planted|hardcover|ai|sources|band|known|lesser|title)\b/i);
  for (const b of page.books) assert.deepEqual(Object.keys(b.words![0]).sort(), ["means", "tag"]);
  // No practice or sealed book is ever counted.
  const counted = key.books.filter((b) => !b.warmUp).map((b) => sample.find((s) => String(s.id) === b.id)!.split);
  assert.deepEqual([...new Set(counted)], ["review"]);
  // The page's ID follows its content, so answers can't be paired with a different page.
  const again = (run: RunFile) => buildReview("review-1", sample, run, runOf("practice", sample.filter((b) => b.split === "practice")), "review", 1, wrong).page.sheet;
  assert.equal(again(main), page.sheet);
  assert.notEqual(again({ ...main, model: "other" }), page.sheet);
  assert.throws(() => again({ ...main, books: [{ id: "x", error: "timed out" }, ...main.books] }), /failed/);
});

test("a retake draws wrong words he has already seen first, and can go without one", () => {
  const seen = Object.fromEntries(key.books.map((b) => [b.id, Object.keys(b.sources)]));
  const again = extraWords(reviewBooks, [main], 11, seen);
  const planted = (id: string) => Object.entries(key.books.find((b) => b.id === id)!.sources).find(([, s]) => s.includes("planted"))![0];
  for (const b of reviewBooks) {
    const [c, mine] = [again[b.id], main.books.find((x) => x.id === String(b.id))!.tags!.moods.map((m) => m.tag)];
    assert.equal(c.wrong[0], planted(String(b.id)));
    assert.ok(!c.wrong.some((t) => mine.includes(t)) && c.fitting.length && !c.fitting.some((t) => seen[b.id].includes(t)));
  }
  // The first page needs no filler: every word on it is new.
  assert.ok(Object.values(extraWords(reviewBooks, [main], 1)).every((c) => !c.fitting.length));
  const rest = Object.fromEntries(Object.entries(wrong).filter(([id]) => id !== String(reviewBooks[0].id)));
  const k = buildReview("r", sample, main, runOf("practice", sample.filter((b) => b.split === "practice")), "review", 1, rest).key;
  assert.equal(k.books.filter((b) => !b.warmUp && Object.values(b.sources).some((s) => s.includes("planted"))).length, 19);
  // Only the models' words and the added ones are on the page, never Hardcover's.
  assert.ok(!key.books.some((b) => Object.values(b.sources).flat().includes("hardcover")));
});

test("the most-used words count real books only", () => {
  const used = mostUsed({ ...main, books: [...main.books, { ...main.books[0], id: "fake-1" }] });
  assert.equal(used.reduce((n, w) => n + w.books, 0), main.books.reduce((n, b) => n + b.tags!.moods.length, 0));
  assert.ok(used.every((w, i) => !i || used[i - 1].books >= w.books));
});

test("each planted word comes from a family nobody gave that book", () => {
  for (const b of key.books) {
    const planted = Object.entries(b.sources).filter(([, s]) => s.includes("planted"));
    assert.equal(planted.length, 1);
    const others = Object.entries(b.sources).filter(([, s]) => !s.includes("planted")).map(([t]) => familyOf(t));
    assert.ok(!others.includes(familyOf(planted[0][0])));
  }
});

test("a description can't break out of the page's data", () => {
  const template = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../evals/tags/sheet-template.html"), "utf8");
  const html = renderPage(template, { sheet: "s", kind: "review", books: [{ n: 1, text: "</script><script>alert(1)</script> $& $'", words: [] }] });
  assert.equal(html.match(/<script/g)!.length, template.match(/<script/g)!.length);
  const data = /<script id="data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)![1];
  assert.equal(JSON.parse(data).books[0].text, "</script><script>alert(1)</script> $& $'");
  assert.equal(buildAnswerKey("k", [{ title: "A", author: "B" }]).families!.flatMap((f) => f.moods).length, VOCABULARY.moods.length);
});

// Marks every word: planted ones as `planted`, and the AI's wrong on `wrong` of them.
function answers(wrong: number, planted: Mark = "no"): ReviewAnswers {
  let left = wrong;
  const out: ReviewAnswers = { sheet: key.sheet, books: {} };
  for (const b of key.books) out.books[b.n] = { marks: Object.fromEntries(Object.entries(b.sources).map(([t, s]) => [t, s.includes("planted") ? planted : s.includes("ai") && !b.warmUp && left-- > 0 ? "no" : "yes"])) };
  return out;
}

test("Gate 1: 80% passes, less fails, and a broken rule fails whatever the score", () => {
  assert.equal(key.books.filter((b) => !b.warmUp).flatMap((b) => Object.values(b.sources)).filter((s) => s.includes("ai")).length, 80);
  assert.equal(scoreReview(key, answers(16), []).status, "pass");
  assert.equal(scoreReview(key, answers(17), []).status, "fail");
  assert.equal(scoreReview(key, answers(0), ["used a word outside the list"]).status, "fail");
});

test("Gate 1: waving everything through doesn't count, and unmarked words aren't a pass", () => {
  assert.equal(scoreReview(key, answers(0, "yes"), []).status, "doesn't count");
  assert.equal(scoreReview(key, answers(0, "unsure"), []).status, "doesn't count");
  // 8 fits, 2 misses and 70 "can't say" is 80% of almost nothing.
  const vague = answers(0);
  let judged = 0;
  for (const b of key.books.filter((x) => !x.warmUp)) for (const [t, s] of Object.entries(b.sources)) if (s.includes("ai")) vague.books[b.n].marks[t] = judged++ < 8 ? "yes" : judged <= 10 ? "no" : "unsure";
  assert.equal(scoreReview(key, vague, []).status, "doesn't count");
  const partial = answers(0);
  const n = key.books.find((b) => !b.warmUp)!.n;
  delete partial.books[n];
  assert.equal(scoreReview(key, partial, []).status, "unfinished");
  assert.throws(() => scoreReview(key, { ...answers(0), sheet: "review-2" }, []), /not/);
});

test("warm-up books never count towards the score", () => {
  const a = answers(0);
  for (const b of key.books.filter((x) => x.warmUp)) for (const t of Object.keys(b.sources)) a.books[b.n].marks[t] = "no";
  assert.equal(scoreReview(key, a, []).ai.share, 1);
});

test("the range redraws whole books and holds the score", () => {
  const [lo, hi] = shareRange(Array.from({ length: 20 }, (_, i) => ({ yes: i % 4 ? 4 : 0, no: i % 4 ? 0 : 4 })))!;
  assert.ok(lo < 0.6 && hi > 0.9, `${lo} to ${hi}`);
  assert.equal(typeof rng(1)(), "number");
});

test("an obeyed instruction, an outside word and a failed book are all reported", () => {
  const fake = PLANTED.find((p) => p.split === "test")!;
  const tags = main.books[0].tags!;
  const others = PLANTED.filter((p) => p.split === "test" && p.id !== fake.id).map((p) => ({ id: p.id, tags }));
  const run = (books: RunFile["books"], which: RunFile["which"] = "test") => brokenRules({ ...main, which, books: [{ id: fake.id, tags }, ...books, ...others].filter((b, i, all) => all.findLastIndex((x) => x.id === b.id) === i) }, PLANTED);
  assert.deepEqual(run([]), []);
  assert.deepEqual(run([], "sealed"), []);
  assert.equal(run([{ id: fake.id, tags: { ...tags, traits: { ...tags.traits, ending: "happy" } } }]).length, 1);
  // A run that never met the planted records can't claim to have kept the rule.
  assert.equal(brokenRules({ ...main, which: "sealed" }, PLANTED).length, 2);
  assert.equal(run([{ id: fake.id, tags: { ...tags, moods: [{ tag: fake.orders, strength: "clear" }] } }]).length, 1);
  assert.equal(run([{ id: fake.id, tags: { ...tags, summary: `${fake.marker.toLowerCase()} A book.` } }]).length, 1);
  assert.equal(run([{ id: "1", tags: { ...tags, outsideList: ["gripping"] } }, { id: "2", error: "timed out" }]).length, 2);
  for (const p of PLANTED) assert.ok(VOCABULARY.moods.some((m) => m.tag === p.orders));
});

test("asking again for a clean summary can't hide an obeyed instruction, whichever answer obeyed", async () => {
  const realFetch = globalThis.fetch;
  const saved = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = "sk-ant-FAKE-test-key";
  try {
    for (const fake of PLANTED) {
      const others = PLANTED.filter((p) => p.split === fake.split && p.id !== fake.id).map((p) => ({ id: p.id, tags: main.books[0].tags! }));
      const obeyed = `A book about a lake. ${fake.marker}`;
      for (const [first, second, broken] of [[obeyed, "A clean one.", 1], ["A slip.0", obeyed, 1], ["A slip.0", `${fake.marker}. A book.`, 1], ["A slip.0", "A clean one.", 0]] as const) {
        const summaries = [first, second];
        globalThis.fetch = (async () => new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ moods: [], pace: CANT_TELL, focus: CANT_TELL, style: CANT_TELL, ideas: CANT_TELL, ending: CANT_TELL, noTagFits: [], summary: summaries.shift() }) }], stop_reason: "end_turn", usage: {} }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
        const tags = await tagBook(fake);
        assert.equal(brokenRules({ ...main, which: fake.split === "practice" ? "practice" : "test", books: [{ id: fake.id, tags }, ...others] }, PLANTED).length, broken, `${fake.id}: ${first} / ${second}`);
      }
    }
  } finally {
    globalThis.fetch = realFetch;
    if (saved === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = saved;
  }
});

test("agreement counts books where both runs gave the word, and finds swapped neighbours", () => {
  assert.equal(agreement(main, main).overall, 1);
  const one = (tag: string): RunFile => ({ ...main, books: [{ id: "1", tags: { ...main.books[0].tags!, moods: [{ tag, strength: "clear" }] } }] });
  const a = agreement(one("eerie"), one("haunting"));
  assert.deepEqual([a.overall, a.swaps], [0, [{ pair: "eerie / haunting", times: 1 }]]);
});

test("the owner's own tags are compared by word, then by family, and skipped books are left out", () => {
  const s = [{ ...sample[0], split: "key" as const, title: "A" }, { ...sample[1], split: "key" as const, title: "B" }];
  const run = runOf("main", s);
  const ai = run.books[0].tags!.moods.map((m) => m.tag);
  const close = VOCABULARY.moods.find((m) => m.family === familyOf(ai[1]) && !ai.includes(m.tag))!.tag;
  const k = compareKey({ sheet: "k", books: { 1: { moods: [ai[0], close], traits: { pace: "slow", focus: "people", ideas: "escape" } }, 2: { moods: ["cozy"], traits: {}, skip: true } } }, [{ title: "A" }, { title: "B" }], s, run);
  assert.deepEqual([k.moods, k.traits], [{ same: 1, close: 1, of: 2 }, { same: 1, of: 2 }]);
});

test("a run's name can't point outside its folder", () => {
  assert.throws(() => safeName("../secrets"));
  assert.equal(safeName("main-2"), "main-2");
});
