// The AI reviewer marks the blind review's 20 books (PAID: about $0.25; capped at $1 by default).
// Only after the owner has finished: it needs his answers, and says nothing about them.
//   REVIEW=<his answers> node --no-warnings --env-file=.env.local --import ./tests/support/resolve.mts evals/tags/review-ai.mts
// Settings: PAGE, the page's name (default review-1); MAX_USD, the cap; AI_SLOT_EVAL_TAG_REVIEWER
// tries another model. The report shows how closely it matches him.
import path from "node:path";
import { modelFor } from "@/lib/ai/gateway";
import { remember } from "../judge/cache";
import { callFailed, StopScoringError } from "../judge/errors";
import { pool } from "../judge/pool";
import { beforePaidCall, recordPaidCall, scoringLimit, spendSummary } from "../judge/spend";
import { OUT_DIR, readJson, safeName, writeFile } from "./files";
import { scoreReview, type ReviewAnswers } from "./report";
import { reviewBook, reviewRequest } from "./reviewer";
import type { SheetKey, SheetPage } from "./sheet";

process.env.MAX_USD ||= "1";
scoringLimit();
const name = safeName(process.env.PAGE ?? "review-1");
const key = readJson<SheetKey>(path.join(OUT_DIR, `${name}-sources.json`), "make the review page first");
const page = readJson<SheetPage>(path.join(OUT_DIR, `${name}-page.json`), "make the review page first");
if (!process.env.REVIEW) throw new Error("REVIEW is the file with your finished answers: the AI reviewer goes second");
const { unmarked, status } = scoreReview(key, readJson<ReviewAnswers>(process.env.REVIEW, "save the answers you copied into it"), []);
if (status === "doesn't count") throw new Error("That review doesn't count (see the report), so there's nothing to compare the AI reviewer with. Nothing was spent.");
if (unmarked) throw new Error(`You still have ${unmarked} words to mark. The AI reviewer goes second, so it can't influence you.`);
if (page.sheet !== key.sheet) throw new Error("The page and its sources don't match: make the page again");
const models = [key.model, key.cheap?.model];
if (models.includes(modelFor("evalTagReviewer"))) throw new Error("The reviewer must be a different model from the ones that did the tagging");

const failed: string[] = [];
const marked = await pool(page.books.filter((b) => !b.warmUp), 4, async (b) => {
  try {
    const { value } = await remember("tag-review", { sheet: key.sheet, request: reviewRequest(b) }, () => reviewBook(b, { before: () => beforePaidCall("review call"), after: recordPaidCall, failed: (status, data) => callFailed("review call", status, data) }));
    return [b.n, { marks: value }] as const;
  } catch (err) {
    if (err instanceof StopScoringError) throw err;
    failed.push(err instanceof Error ? err.message : String(err));
    return null;
  }
});
if (failed.length) {
  console.log(`${failed.length} books failed (first: ${failed[0]}). Run the same command again: finished books aren't paid for twice.`);
  process.exitCode = 1;
} else {
  writeFile(path.join(OUT_DIR, `${name}-ai.json`), JSON.stringify({ sheet: key.sheet, model: modelFor("evalTagReviewer"), books: Object.fromEntries(marked.filter((m) => m !== null)) }, null, 1));
  console.log(`The AI reviewer (${modelFor("evalTagReviewer")}) marked ${marked.length} books. ${spendSummary()}\nNow run the report.`);
}
