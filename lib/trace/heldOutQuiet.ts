// Held-out readers stay sealed in the dev server's own output too (decision 3.28). An eval run
// tags each request; for a held-out tag (heldout-…) the engine's book-naming log lines (pick
// sources, shortening, the description check, catalog lookups) and the local search log are
// withheld, so a terminal screenshot or a log file can't show a held-out reader's books or
// searches. Errors and counts still print: they name no books and are needed to diagnose a run.
// Logging only: nothing here changes what the engine does or what models see.
import { AsyncLocalStorage } from "node:async_hooks";

const HELD_OUT_TAG = /^heldout-/;
const quiet = new AsyncLocalStorage<boolean>();

/** Whether an eval tag marks a held-out reader's request. */
export const isHeldOutTag = (tag: string | null | undefined): boolean => typeof tag === "string" && HELD_OUT_TAG.test(tag);

/** Runs one request, withholding book-naming log lines when its tag is held-out. */
export function withHeldOutQuiet<T>(evalTag: string | null, fn: () => T): T {
  return quiet.run(isHeldOutTag(evalTag), fn);
}

/** True while handling a held-out request. */
export const inHeldOutRequest = (): boolean => quiet.getStore() === true;

/** Detail that may quote model text (a rejected attempt's reasons): shown, except for held-out
 * requests, where the line keeps its shape and the detail stays in the debug trace. */
export function quietDetail(detail: string): string {
  return inHeldOutRequest() ? "details withheld for a held-out reader (see the trace)" : detail;
}

/** A log line that may name books or reader searches: printed, except for held-out requests. */
export function bookLog(line: string): void {
  if (!inHeldOutRequest()) console.log(line);
}
