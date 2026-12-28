// Prints the tag trial's report (free; safe to paste). Shows whatever exists so far.
//   RUN=main node --no-warnings --import ./tests/support/resolve.mts evals/tags/report.mts
// Settings: RUN the main run (default main); REPEAT, SHOWN, CHEAP, CHEAP_REPEAT the other runs' names
// (defaults repeat, shown, cheap, cheap-repeat; skipped if missing); REVIEW and ANSWER_KEY, files holding the answers copied
// from the pages; SECOND_REVIEW=1 or RETAKE=1 when the answers are from those pages.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRun, loadSample, OUT_DIR, PLANTED, readJson, runFile, type RunFile } from "./files";
import { agreement, brokenRules, byStrength, cantTell, compareKey, familyClashes, mostUsed, PASS_MARK, perBand, scoreReview, compareModels, type KeyAnswers, type ReviewAnswers, type Tally } from "./report";
import { checkReviewer, SCORE_GAP } from "./reviewer";
import { VOCABULARY } from "@/lib/tags/vocabulary";
import type { SheetKey } from "./sheet";

const pct = (n: number | null | undefined) => (n === null || n === undefined ? "n/a" : `${Math.round(n * 100)}%`);
const share = (t: Tally) => `${pct(t.share)} (${t.yes} fit, ${t.no} don't, ${t.unsure} can't say)`;
const strengthLine = (s: ReturnType<typeof byStrength>) => `- Words it called a hint: ${share(s.hint)}; clear or strong ones: ${share(s.stronger)}. For information only`;
const sample = loadSample();
const main = loadRun(process.env.RUN ?? "main");
// A comparison run only means something with the same instructions. One named in a setting must match;
// a leftover found by its default name is skipped with a note.
const skipped: string[] = [];
const other = (setting: string, fallback: string, sameSetup = false, like = main): RunFile | undefined => {
  const name = process.env[setting];
  const run = name ? loadRun(name) : existsSync(runFile(fallback)) ? loadRun(fallback) : undefined;
  if (!run || (run.instructions === like.instructions && run.which === like.which && (!sameSetup || (run.model === like.model && run.names === like.names)))) return run;
  const why = `run "${run.name}" used different instructions, books or settings from "${like.name}"`;
  if (name) throw new Error(`Can't compare: ${why}`);
  skipped.push(why);
  return undefined;
};
const say = (...lines: string[]) => console.log(lines.join("\n"));
const broken = brokenRules(main, PLANTED);

say(`# Tag trial: run "${main.name}"`, `${main.books.length} books · ${main.model} · vocabulary ${main.vocabulary} · ${main.tagger} (${main.instructions}) · titles ${main.names}`, "", "## Rules", ...(broken.length ? broken.map((b) => `- BROKEN: ${b}`) : ["- All kept: no words outside the list, no hidden instruction obeyed, every book tagged"]));

const slips = main.books.filter((b) => b.tags?.summaryProblem);
if (slips.length) say(`- Summaries with a slip, even after asking again: ${slips.length} (their tags still count)`);
const cheap = other("CHEAP", "cheap");
if (process.env.CHEAP_REPEAT && !cheap) throw new Error("CHEAP_REPEAT needs the cheaper model's first run: set CHEAP too");
const cheapRepeat = cheap && other("CHEAP_REPEAT", "cheap-repeat", true, cheap);

let reviewed = false;
if (process.env.REVIEW) {
  const page = `${process.env.SECOND_REVIEW === "1" ? "review-2" : "review-1"}${process.env.RETAKE === "1" ? "-retake" : ""}`;
  const key = readJson<SheetKey>(path.join(OUT_DIR, `${page}-sources.json`), "make the review page first");
  if (key.run !== main.name || key.instructions !== main.instructions || key.model !== main.model) throw new Error(`The review page was made from run "${key.run}" (${key.instructions}), not this one`);
  const answers = readJson<ReviewAnswers>(process.env.REVIEW, "save the answers you copied into it");
  const r = scoreReview(key, answers, broken);
  reviewed = r.status === "pass" || r.status === "fail";
  // No score until it can count: knowing it would colour the marks still to come.
  if (r.status === "unfinished") say("", `## Gate 1: UNFINISHED, ${r.unmarked} words still to mark`);
  else if (r.status === "doesn't count") say("", "## Gate 1: DOESN'T COUNT", "- Too few words were judged, or too many planted wrong words were marked as fitting. No score is shown. Take it once more on a fresh page (RETAKE=1).");
  else say("", `## Gate 1: ${r.status === "pass" ? "PASS" : "FAIL"}`, `- The AI's words: ${share(r.ai)}, needed ${pct(PASS_MARK)}${r.ai.range ? `; likely range ${pct(r.ai.range[0])} to ${pct(r.ai.range[1])}` : ""}`, ...(broken.length ? ["- A rule was broken (above), which fails it whatever the score"] : []), `- Words per book: ${r.ai.perBook.toFixed(1)}`,
    `- Planted wrong words let through: ${r.planted.yes} of ${r.planted.yes + r.planted.no}. The more there are, the more generous the score above`, strengthLine(byStrength(key, answers, main, "ai")), ...(r.hardcover.yes + r.hardcover.no ? [`- Hardcover's words, for context: ${share(r.hardcover)}`] : []), ...Object.entries(r.byBand).map(([b, t]) => `- ${b === "known" ? "Well-known" : "Lesser-known"} books: ${share(t)}`),
    `- Most often wrong: ${r.weakest.slice(0, 8).map((w) => `${w.tag} (${w.no} of ${w.of})`).join(", ") || "none"}`, `- Missing feelings noted: ${r.missing.join("; ") || "none"}`);
  if (reviewed && key.cheap) {
    const c = compareModels(key, answers);
    const points = (n: number) => `${n > 0 ? "+" : ""}${Math.round(n * 100)}`;
    say("", "## The cheaper model, in your blind review", `- ${key.cheap.model}: ${share(c.cheap)}; ${key.model}: ${share(c.main)}`,
      `- Difference: ${c.gap === null || !c.range ? "n/a" : `${points(c.gap)} points (likely range ${points(c.range[0])} to ${points(c.range[1])})`}: ${{ worse: "really lower", better: "really higher", "can't tell": "too close to tell on 20 books" }[c.verdict]}`,
      ...(cheap?.name === key.cheap.run ? [strengthLine(byStrength(key, answers, cheap, "cheap"))] : []),
      `- Fitting words per book: ${c.fitting.cheap.toFixed(1)} against ${c.fitting.main.toFixed(1)}`,
      ...(c.verdict === "worse" || (c.cheap.share ?? 0) < PASS_MARK ? ["- Next: try open-weight models on the same books (marks.mts)"] : []));
  }
  const second = path.join(OUT_DIR, `${page}-ai.json`);
  if (reviewed && existsSync(second)) {
    const ai = readJson<ReviewAnswers & { model: string }>(second, "");
    const v = checkReviewer(key, answers, ai);
    const a = v.agreement;
    say("", "## The AI reviewer (a second opinion; never counts towards Gate 1)", `- ${ai.model} gave your answer on ${a.agreed} of ${a.compared} words. Beyond luck: ${a.kappa?.toFixed(2) ?? "n/a"}${a.low !== null && a.high !== null ? ` (likely range ${a.low.toFixed(2)} to ${a.high.toFixed(2)})` : ""}, needed 0.6`,
      `- Wrong words you turned away that it turned away too, planted ones aside: ${a.weakAgreed} of ${a.weakByMain}; planted words it caught: ${pct(v.plantedCaught)}`, `- Its score for the main model: ${pct(v.mainShare)}; yours: ${pct(v.ownerShare)} (needed within ${SCORE_GAP * 100} points)`,
      `- ${v.trusted ? "Close enough to you to check books you can't read by hand, with spot checks" : v.tooFew ? "Can't tell: you turned away too few words to test whether it spots wrong ones" : "Not close enough to rely on alone"}`, `- Where you differed most: ${v.apart.slice(0, 6).map((w) => `${w.tag} (${w.times})`).join(", ") || "nowhere"}`);
  }
}

const bands = (run: RunFile) => Object.entries(perBand(run, sample)).map(([b, v]) => `${b === "known" ? "well known" : "lesser known"} ${v.moods.toFixed(1)} moods (${v.strong.toFixed(1)} strong)`).join(", ");
say("", "## Fame", `- Titles ${main.names}: ${bands(main)}`);
const shown = other("SHOWN", "shown");
if (shown) say(`- Titles ${shown.names}: ${bands(shown)}`);
const repeat = other("REPEAT", "repeat", true);
if (repeat) {
  const a = agreement(main, repeat);
  say("", "## Asked twice", `- Same mood both times: ${pct(a.overall)}`, `- Swapped for each other: ${a.swaps.slice(0, 8).map((s) => `${s.pair} (${s.times})`).join(", ") || "none"}`,
    `- Least steady (5 or more books): ${a.tags.filter((t) => t.either >= 5).sort((x, y) => x.both / x.either - y.both / y.either).slice(0, 6).map((t) => `${t.tag} ${t.both} of ${t.either}`).join(", ") || "too few books per word to say"}`);
}
if (cheap) say("", "## Cheaper model against the main one", `- ${cheap.model} gives the same moods ${pct(agreement(main, cheap).overall)} of the time. That's agreement, not quality: your blind review shows which is better`, ...brokenRules(cheap, PLANTED).map((b) => `- BROKEN: ${b}`));
if (cheap && cheapRepeat) say(`- ${cheap.model} asked twice: same mood both times ${pct(agreement(cheap, cheapRepeat).overall)}`);
for (const run of [shown, repeat, cheapRepeat]) for (const b of run ? brokenRules(run, PLANTED) : []) say(`- BROKEN in run "${run!.name}": ${b}`);
for (const why of skipped) say(`- Left out: ${why}`);
const seen = new Map<string, number>();
for (const b of main.books) for (const m of b.tags?.moods ?? []) seen.set(m.tag, (seen.get(m.tag) ?? 0) + 1);
const clash = familyClashes(main, sample);
say("", "## The list", `- Used on fewer than 5 books, so unproven: ${[...seen].filter(([, n]) => n < 5).length} words; never used: ${VOCABULARY.moods.length - seen.size}`, `- No word for: ${main.books.flatMap((b) => b.tags?.noTagFits ?? []).join("; ") || "nothing"}`, `- "Can't tell": ${cantTell(main).map((t) => `${t.trait} ${pct(t.share)}`).join(", ")}`,
  `- No family in common with Hardcover: ${clash.clashes.length} of ${clash.compared}`,
  // Naming a book's words before the review is finished would say which are the AI's.
  ...(reviewed || main.which === "practice" ? clash.clashes.slice(0, 5).map((c) => `  - ${c}`) : ["  - The books are named once the blind review is done"]));
// Which words the models lean on would colour marks still to come, so this waits for the review too.
if (reviewed || main.which === "practice") for (const run of [main, cheap]) if (run) {
  const books = run.books.filter((b) => !PLANTED.some((p) => p.id === b.id)).length;
  say(`- ${run.model} used most: ${mostUsed(run).slice(0, 8).map((w) => `${w.tag} (${w.books} of ${books} books)`).join(", ")}. A word on most books doesn't help tell them apart`);
}
if (process.env.ANSWER_KEY) {
  const books = (JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "answer-key-books.json"), "utf8")) as { books: Array<{ title: string }> }).books;
  const k = compareKey(readJson<KeyAnswers>(process.env.ANSWER_KEY, "save the answers you copied into it"), books, sample, main);
  say("", "## Your own books", `- Of your ${k.moods.of} moods, the AI gave the same word for ${k.moods.same} and a close one for ${k.moods.close}`, `- Traits you both answered: ${k.traits.same} of ${k.traits.of} the same`, ...k.lines.map((l) => `- ${l}`));
}
