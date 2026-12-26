// Writes a review page to open in a browser (free). It saves progress as you go.
//   KIND=key node --no-warnings --import ./tests/support/resolve.mts evals/tags/make-sheet.mts
//   KIND=review RUN=main node --no-warnings --import ./tests/support/resolve.mts evals/tags/make-sheet.mts
// Settings: KIND key (your 10 books, before the AI runs) or review (the 20 descriptions, after).
//   For review: RUN, the run being judged; CHEAP, the cheaper model's run, whose words go in too
//   (default cheap; none leaves it out); WARM_UP_RUN (default practice); SECOND_REVIEW=1 uses the
//   sealed books, only after a first review that failed; RETAKE=1 makes one fresh page (new planted
//   words, new order) for the same books, only after a review that didn't count.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRun, loadSample, OUT_DIR, readJson, writeFile } from "./files";
import { buildAnswerKey, buildReview, renderPage, type SheetKey } from "./sheet";

const here = path.dirname(fileURLToPath(import.meta.url));
const template = readFileSync(path.join(here, "sheet-template.html"), "utf8");
const kind = process.env.KIND;
let name: string;
let html: string;
if (kind === "key") {
  name = "answer-key";
  html = renderPage(template, buildAnswerKey(name, readJson<{ books: Array<{ title: string; author: string }> }>(path.join(here, "answer-key-books.json"), "it's in the repo").books));
} else if (kind === "review") {
  const second = process.env.SECOND_REVIEW === "1";
  const run = loadRun(process.env.RUN ?? "main");
  const retake = process.env.RETAKE === "1";
  name = `${second ? "review-2" : "review-1"}${retake ? "-retake" : ""}`;
  const { page, key } = buildReview(name, loadSample(), run, loadRun(process.env.WARM_UP_RUN ?? "practice"), second ? "sealed" : "review", (second ? 2 : 1) + (retake ? 10 : 0), process.env.CHEAP === "none" ? undefined : loadRun(process.env.CHEAP ?? "cheap"));
  const sources = path.join(OUT_DIR, `${name}-sources.json`);
  // Replacing the sources would orphan answers already given on the first page.
  if (existsSync(sources) && readJson<SheetKey>(sources, "").sheet !== key.sheet) throw new Error(`${name} was already made from different tags, so answers may exist for it. Tell Claude before deleting ${name}-sources.json.`);
  html = renderPage(template, page);
  writeFile(sources, JSON.stringify(key, null, 1));
  // What the page shows, for the AI reviewer: no sources in it.
  writeFile(path.join(OUT_DIR, `${name}-page.json`), JSON.stringify(page, null, 1));
} else throw new Error("KIND is key or review");
const file = path.join(OUT_DIR, `${name}.html`);
writeFile(file, html);
console.log(`Wrote ${path.relative(process.cwd(), file)}. Download it and open it in your browser.${kind === "review" ? `\nDon't open ${name}-sources.json until you've finished: it says which words are whose.` : ""}`);
