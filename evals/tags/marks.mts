// The reusable answer sheet (free): saves the owner's marks, and scores later models against them.
//   Save a finished review:  REVIEW=<answers> node --no-warnings --import ./tests/support/resolve.mts evals/tags/marks.mts
//   Score another model:     RUN=<run> node --no-warnings --import ./tests/support/resolve.mts evals/tags/marks.mts
//   Save the extra page:     RUN=<run> EXTRA=<answers> node ... evals/tags/marks.mts
// Settings: PAGE, the reviewed page's name (default review-1); RETAKE=1, a fresh extra page after one
// that was marked differently (on both the scoring and the saving command). Scoring a model with new words writes
// a short page with only those words, results/tags/extra-<run>.html.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRun, loadSample, OUT_DIR, PLANTED, readJson, safeName, writeFile } from "./files";
import { addExtra, addMarks, buildExtra, emptySheet, scoreRun, type AnswerSheet, type ExtraKey } from "./marks";
import { brokenRules, scoreReview, type ReviewAnswers } from "./report";
import { renderPage, type SheetKey } from "./sheet";

const here = path.dirname(fileURLToPath(import.meta.url));
// Committed, so his work outlives the Codespace; a dry run keeps its own copy elsewhere.
const FILE = path.join(process.env.TAG_TRIAL_DIR ? OUT_DIR : here, "answer-sheet-v1.json");
const sample = loadSample();
let sheet = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as AnswerSheet) : emptySheet();
const save = () => writeFile(FILE, `${JSON.stringify(sheet, null, 1)}\n`);
const total = () => Object.values(sheet.books).reduce((n, b) => n + Object.keys(b.marks).length, 0);
const pct = (n: number | null) => (n === null ? "n/a" : `${Math.round(n * 100)}%`);

if (process.env.REVIEW) {
  const key = readJson<SheetKey>(path.join(OUT_DIR, `${safeName(process.env.PAGE ?? "review-1")}-sources.json`), "make the review page first");
  const answers = readJson<ReviewAnswers>(process.env.REVIEW, "save the answers you copied into it");
  if (scoreReview(key, answers, []).status === "doesn't count") throw new Error("That review doesn't count, so its marks aren't saved");
  sheet = addMarks(sheet, key, answers, sample);
  save();
  console.log(`Saved: ${total()} marks on ${Object.keys(sheet.books).length} books in ${path.relative(process.cwd(), FILE)}.`);
} else if (process.env.RUN) {
  const run = loadRun(process.env.RUN);
  const retake = process.env.RETAKE === "1";
  const name = `extra-${run.name}${retake ? "-retake" : ""}`;
  const sources = path.join(OUT_DIR, `${name}-sources.json`);
  if (process.env.EXTRA) {
    const added = addExtra(sheet, readJson<ExtraKey>(sources, "score the run first"), readJson<ReviewAnswers>(process.env.EXTRA, "save the answers you copied into it"), sample);
    sheet = added.sheet;
    save();
    console.log(`Saved: ${total()} marks. Words you were asked again got the same answer ${added.same} of ${added.of} times.`);
  }
  if (!Object.keys(sheet.books).length) throw new Error("No marks are saved yet: save a finished review first (REVIEW=...)");
  const s = scoreRun(sheet, run, sample);
  const fresh = s.unmarked.reduce((n, b) => n + b.tags.length, 0);
  for (const b of brokenRules(run, PLANTED)) console.log(`BROKEN: ${b}`);
  if (s.otherSetup) console.log("NOTE: this run used other instructions or settings than the ones you reviewed, so a difference may not be the model.");
  if (!s.books) throw new Error(`You haven't marked any of the books in run "${run.name}" (${run.which})`);
  if (!fresh) console.log(`${run.model} (run "${run.name}", ${run.which} books): ${pct(s.tally.share)} of its words fit (${s.tally.yes} fit, ${s.tally.no} don't, ${s.tally.unsure} can't say)${s.range ? `, likely range ${pct(s.range[0])} to ${pct(s.range[1])}` : ""}, on ${s.books} books; ${s.fitting.toFixed(1)} fitting words a book.`);
  else {
    // No part-score: the words already marked are the ones earlier models also gave, so they flatter it.
    const { page, key } = buildExtra(name, sheet, run, sample, retake ? 2 : 1);
    if (existsSync(sources) && readJson<ExtraKey>(sources, "").sheet !== key.sheet) throw new Error(`${name} was already made with other words, so answers may exist for it. Tell Claude before deleting ${name}-sources.json.`);
    writeFile(sources, JSON.stringify(key, null, 1));
    writeFile(path.join(OUT_DIR, `${name}.html`), renderPage(readFileSync(path.join(here, "sheet-template.html"), "utf8"), page));
    console.log(`${run.model} gave ${fresh} words you haven't marked, on ${s.unmarked.length} of ${s.books} books. Mark them in ${path.relative(process.cwd(), path.join(OUT_DIR, `${name}.html`))}, then run this again with EXTRA=<your answers>${retake ? " and RETAKE=1" : ""}.`);
  }
} else throw new Error("Set REVIEW to save a review, or RUN to score a model");
