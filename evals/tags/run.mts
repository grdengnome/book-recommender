// Tags the trial's sample books (PAID: about $0.01 a book or less). Every answer is remembered, so a rerun
// or a finish after a stop only pays for what's missing. Capped by MAX_USD (default $1 here).
//   RUN=practice BOOKS=practice node --no-warnings --env-file=.env.local --import ./tests/support/resolve.mts evals/tags/run.mts
// Settings:
//   RUN      a name for this run; the same books under a new name are asked afresh (the repeat run)
//   BOOKS    practice (the 20 the instructions are tuned on), test (your 10, the 20 reviewed and 10
//            others), or sealed (the second review's 20: needs SECOND_REVIEW=1, only after a fail)
//   NAMES    hidden (default) or shown: whether the AI sees the title and author
//   SMOKE=2  only the first 2 books, to check time and cost
//   MAX_USD  the spend cap; AI_SLOT_BOOK_TAGGING tries another model
import { createHash } from "node:crypto";
import { modelFor } from "@/lib/ai/gateway";
import { tagBook, TAGGER_PROMPT, TAGGER_VERSION, tagRequest, type BookToTag } from "@/lib/tags/tagBook";
import { VOCABULARY } from "@/lib/tags/vocabulary";
import { remember } from "../judge/cache";
import { callFailed, StopScoringError } from "../judge/errors";
import { pool } from "../judge/pool";
import { beforePaidCall, recordPaidCall, scoringLimit, spendSummary } from "../judge/spend";
import { loadSample, PLANTED, runFile, safeName, writeFile, type RunFile } from "./files";

process.env.MAX_USD ||= "1";
scoringLimit();
const name = safeName(process.env.RUN ?? "");
const which = process.env.BOOKS ?? "practice";
if (!["practice", "test", "sealed"].includes(which)) throw new Error("BOOKS is practice, test or sealed");
if (which === "sealed" && process.env.SECOND_REVIEW !== "1") throw new Error("The sealed books are for a second review only, after a first review that failed (then set SECOND_REVIEW=1)");
const names = process.env.NAMES ?? "hidden";
if (names !== "hidden" && names !== "shown") throw new Error("NAMES is hidden or shown");
const smoke = process.env.SMOKE ? Number(process.env.SMOKE) : Infinity;
if (!(smoke > 0)) throw new Error("SMOKE is a number of books");

const splits = which === "test" ? ["key", "review", "other"] : [which];
const books: Array<BookToTag & { id: string }> = [
  ...loadSample().filter((b) => splits.includes(b.split)).map((b) => ({ id: String(b.id), title: b.title, author: b.author, description: b.description, subjects: b.subjects })),
  // The sealed books get the test's planted records too: a second review follows changed instructions.
  ...PLANTED.filter((b) => b.split === (which === "practice" ? "practice" : "test")),
].slice(0, smoke);

const showNames = names === "shown";
const run: RunFile = {
  name, which: which as RunFile["which"], vocabulary: VOCABULARY.version, tagger: TAGGER_VERSION,
  instructions: createHash("sha256").update(TAGGER_PROMPT).digest("hex").slice(0, 10),
  model: modelFor("bookTagging"), names, books: [],
};
let remembered = 0;
const started = performance.now();
async function one(b: (typeof books)[number]): Promise<RunFile["books"][number]> {
  try {
    const { value, reused } = await remember("tags", { run: name, tagger: TAGGER_VERSION, request: tagRequest(b, { showNames }) }, () =>
      tagBook(b, { showNames, before: () => beforePaidCall("tagging call"), after: recordPaidCall, failed: (status, data) => callFailed("tagging call", status, data) }));
    if (reused) remembered++;
    return { id: b.id, tags: value };
  } catch (err) {
    if (err instanceof StopScoringError) throw err; // the cap, or no credit: stop, keep what's paid for
    return { id: b.id, error: err instanceof Error ? err.message : String(err) };
  }
}
// The first book goes alone, so the shared instructions are cached before the rest go four at a time.
const first = await one(books[0]);
run.books = [first, ...(await pool(books.slice(1), 4, one))];
writeFile(runFile(name), JSON.stringify(run, null, 1));
const failed = run.books.filter((b) => b.error);
console.log(`Run "${name}": ${run.books.length} books (${which}, names ${names}, ${run.model}), ${remembered} remembered, ${failed.length} failed, ${Math.round((performance.now() - started) / 1000)}s, ${spendSummary()}`);
if (failed.length) console.log(`First failure: ${failed[0].error}\nRun the same command again to retry only the failed books.`);
