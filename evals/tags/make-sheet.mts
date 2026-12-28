// Writes a review page to open in a browser. It saves progress as you go. The answer key is free; a
// review page costs about $0.25 once, to have a separate model confirm each planted word is wrong.
//   KIND=key node --no-warnings --import ./tests/support/resolve.mts evals/tags/make-sheet.mts
//   KIND=review RUN=main node --no-warnings --env-file=.env.local --import ./tests/support/resolve.mts evals/tags/make-sheet.mts
// Settings: KIND key (your 10 books, before the AI runs) or review (the 20 descriptions, after).
//   For review: RUN, the run being judged; CHEAP, the cheaper model's run, whose words go in too
//   (default cheap; none leaves it out); WARM_UP_RUN (default practice); SECOND_REVIEW=1 uses the
//   sealed books, only after a first review that failed; RETAKE=1 makes one fresh page (other planted
//   words, new order) for the same books, only after a review that didn't count; MAX_USD, the cap (default 1).
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRun, loadSample, OUT_DIR, readJson, writeFile } from "./files";
import { buildAnswerKey, buildReview, extraWords, renderPage, type Extras, type SheetKey } from "./sheet";
import { usableSubjects } from "@/lib/tags/tagBook";
import { modelFor } from "@/lib/ai/gateway";
import { remember } from "../judge/cache";
import { callFailed } from "../judge/errors";
import { pool } from "../judge/pool";
import { beforePaidCall, recordPaidCall, scoringLimit, spendSummary } from "../judge/spend";
import { checkedExtras, reviewBook, reviewRequest } from "./reviewer";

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
  const sample = loadSample();
  const cheap = process.env.CHEAP === "none" ? undefined : loadRun(process.env.CHEAP ?? "cheap");
  const split = second ? "sealed" : "review";
  const seed = (second ? 2 : 1) + (retake ? 10 : 0);
  const sources = path.join(OUT_DIR, `${name}-sources.json`);
  // Checked before paying: a page from before Dec 27, 2026 can't be made again.
  if (existsSync(sources) && readJson<SheetKey>(sources, "").books.some((b) => Object.values(b.sources).flat().includes("hardcover"))) throw new Error(`${name} was already made, before the page changed. For the retake, add RETAKE=1. Nothing was spent.`);
  const before = retake ? readJson<SheetKey>(path.join(OUT_DIR, `${second ? "review-2" : "review-1"}-sources.json`), "a retake follows a finished first page") : undefined;
  const seen = before && Object.fromEntries(before.books.filter((b) => !b.warmUp).map((b) => [b.id, Object.keys(b.sources)]));
  const books = sample.filter((b) => b.split === split);
  const candidates = extraWords(books, cheap ? [run, cheap] : [run], seed, seen);
  // PAID (about $0.25, once): a model that did none of the tagging confirms each wrong word is wrong.
  process.env.MAX_USD ||= "1";
  scoringLimit();
  if ([run.model, cheap?.model].includes(modelFor("evalTagReviewer"))) throw new Error("The model that checks the wrong words must be a different one from the taggers");
  let unusable = 0;
  const ask = async (q: Parameters<typeof reviewRequest>[0]) => (await remember("tag-wrong-word", { request: reviewRequest(q) }, () => reviewBook(q, { before: () => beforePaidCall("wrong-word check"), after: recordPaidCall, failed: (status, data) => callFailed("wrong-word check", status, data) }))).value;
  const checked = await pool(books, 4, async (b) => {
    const id = String(b.id);
    try {
      return [id, await checkedExtras({ n: 0, text: b.description, subjects: usableSubjects(b.subjects) }, candidates[id], seen?.[id], ask)] as const;
    } catch (err) {
      // An unreadable answer's message names the words, which would give the planted ones away.
      if (!(err instanceof Error && err.message.startsWith("review answer"))) throw err;
      unusable++;
      return [id, {}] as const;
    }
  });
  if (unusable) throw new Error(`The wrong-word check failed for ${unusable} books. Run the same command again: finished books aren't paid for twice.`);
  const extras: Record<string, Extras> = Object.fromEntries(checked);
  const confirmed = Object.values(extras).filter((e) => e.planted).length;
  if (confirmed < books.length * 0.9) throw new Error(`Only ${confirmed} of ${books.length} books have a confirmed wrong word, too few for the check on the marks. Tell Claude.`);
  // A new wrong word with no new fitting word beside it could be spotted from memory. The message
  // stays vague, since the reviewer reads it.
  const exposed = seen ? books.filter((b) => { const e = extras[String(b.id)]; return e.planted && !e.filler && !seen[String(b.id)]?.includes(e.planted); }).length : 0;
  console.log(`Wrong words confirmed for ${confirmed} of ${books.length} books.${exposed ? ` ${exposed} books have no spare word (tell Claude).` : ""} ${spendSummary()}`);
  const { page, key } = buildReview(name, sample, run, loadRun(process.env.WARM_UP_RUN ?? "practice"), split, seed, extras, cheap);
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
