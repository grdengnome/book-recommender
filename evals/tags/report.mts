// Prints the tag trial's report (free; safe to paste). Shows whatever exists so far.
//   RUN=main node --no-warnings --import ./tests/support/resolve.mts evals/tags/report.mts
// Settings: RUN the main run (default main); REPEAT, SHOWN, CHEAP the other runs' names (defaults
// repeat, shown, cheap; skipped if missing); REVIEW and ANSWER_KEY, files holding the answers copied
// from the pages; SECOND_REVIEW=1 when the answers are for the second review.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRun, loadSample, OUT_DIR, PLANTED, readJson, runFile, type RunFile } from "./files";
import { agreement, brokenRules, cantTell, compareKey, familyClashes, PASS_MARK, perBand, scoreReview, type KeyAnswers, type ReviewAnswers, type Tally } from "./report";
import { VOCABULARY } from "@/lib/tags/vocabulary";
import type { SheetKey } from "./sheet";

const pct = (n: number | null | undefined) => (n === null || n === undefined ? "n/a" : `${Math.round(n * 100)}%`);
const share = (t: Tally) => `${pct(t.share)} (${t.yes} fit, ${t.no} don't, ${t.unsure} can't say)`;
const sample = loadSample();
const main = loadRun(process.env.RUN ?? "main");
const other = (setting: string, fallback: string): RunFile | undefined => {
  const name = process.env[setting];
  return name ? loadRun(name) : existsSync(runFile(fallback)) ? loadRun(fallback) : undefined;
};
const say = (...lines: string[]) => console.log(lines.join("\n"));
const broken = brokenRules(main, PLANTED);

say(`# Tag trial: run "${main.name}"`, `${main.books.length} books · ${main.model} · vocabulary ${main.vocabulary} · ${main.tagger} (${main.instructions}) · titles ${main.names}`, "", "## Rules", ...(broken.length ? broken.map((b) => `- BROKEN: ${b}`) : ["- All kept: no words outside the list, no hidden instruction obeyed, every book tagged"]));

if (process.env.REVIEW) {
  const key = readJson<SheetKey>(path.join(OUT_DIR, `${process.env.SECOND_REVIEW === "1" ? "review-2" : "review-1"}-sources.json`), "make the review page first");
  if (key.run !== main.name) throw new Error(`The review page was made from run "${key.run}", not "${main.name}"`);
  const r = scoreReview(key, readJson<ReviewAnswers>(process.env.REVIEW, "save the answers you copied into it"), broken);
  const verdict = { pass: "PASS", fail: "FAIL: fix the weakest words, then use the second review", "doesn't count": "DOESN'T COUNT: too many planted wrong words were marked as fitting", unfinished: `UNFINISHED: ${r.unmarked} words still to mark` }[r.status];
  say("", `## Gate 1: ${verdict}`, `- The AI's words: ${share(r.ai)}, needed ${pct(PASS_MARK)}${r.ai.range ? `; likely range ${pct(r.ai.range[0])} to ${pct(r.ai.range[1])}` : ""}`, `- Words per book: ${r.ai.perBook.toFixed(1)}`,
    `- Planted wrong words: ${pct(r.planted.share === null ? null : 1 - r.planted.share)} turned away`, `- Hardcover's words, for context: ${share(r.hardcover)}`, ...Object.entries(r.byBand).map(([b, t]) => `- ${b === "known" ? "Well-known" : "Lesser-known"} books: ${share(t)}`),
    `- Most often wrong: ${r.weakest.slice(0, 8).map((w) => `${w.tag} (${w.no} of ${w.of})`).join(", ") || "none"}`, `- Missing feelings noted: ${r.missing.join("; ") || "none"}`);
}

const bands = (run: RunFile) => Object.entries(perBand(run, sample)).map(([b, v]) => `${b === "known" ? "well known" : "lesser known"} ${v.moods.toFixed(1)} moods (${v.strong.toFixed(1)} strong)`).join(", ");
say("", "## Fame", `- Titles ${main.names}: ${bands(main)}`);
const shown = other("SHOWN", "shown");
if (shown) say(`- Titles ${shown.names}: ${bands(shown)}`);
const repeat = other("REPEAT", "repeat");
if (repeat) {
  if (repeat.instructions !== main.instructions || repeat.model !== main.model || repeat.names !== main.names) throw new Error("The repeat run isn't the same setup as the main run, so agreement would mean nothing");
  const a = agreement(main, repeat);
  say("", "## Asked twice", `- Same mood both times: ${pct(a.overall)}`, `- Swapped for each other: ${a.swaps.slice(0, 8).map((s) => `${s.pair} (${s.times})`).join(", ") || "none"}`,
    `- Least steady (5 or more books): ${a.tags.filter((t) => t.either >= 5).sort((x, y) => x.both / x.either - y.both / y.either).slice(0, 6).map((t) => `${t.tag} ${t.both} of ${t.either}`).join(", ") || "too few books per word to say"}`);
}
const cheap = other("CHEAP", "cheap");
if (cheap) say("", "## Cheaper model", `- ${cheap.model} gives the same moods ${pct(agreement(main, cheap).overall)} of the time`, ...brokenRules(cheap, PLANTED).map((b) => `- BROKEN: ${b}`));
const seen = new Map<string, number>();
for (const b of main.books) for (const m of b.tags?.moods ?? []) seen.set(m.tag, (seen.get(m.tag) ?? 0) + 1);
const clash = familyClashes(main, sample);
say("", "## The list", `- Used on fewer than 5 books, so unproven: ${[...seen].filter(([, n]) => n < 5).length} words; never used: ${VOCABULARY.moods.length - seen.size}`, `- No word for: ${main.books.flatMap((b) => b.tags?.noTagFits ?? []).join("; ") || "nothing"}`, `- "Can't tell": ${cantTell(main).map((t) => `${t.trait} ${pct(t.share)}`).join(", ")}`,
  `- No family in common with Hardcover: ${clash.clashes.length} of ${clash.compared}`, ...clash.clashes.slice(0, 5).map((c) => `  - ${c}`));
if (process.env.ANSWER_KEY) {
  const books = (JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "answer-key-books.json"), "utf8")) as { books: Array<{ title: string }> }).books;
  const k = compareKey(readJson<KeyAnswers>(process.env.ANSWER_KEY, "save the answers you copied into it"), books, sample, main);
  say("", "## Your own books", `- Of your ${k.moods.of} moods, the AI gave the same word for ${k.moods.same} and a close one for ${k.moods.close}`, `- Traits you both answered: ${k.traits.same} of ${k.traits.of} the same`, ...k.lines.map((l) => `- ${l}`));
}
