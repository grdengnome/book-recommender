// The spend cap for one scoring (sweep S10; evals/CLAUDE.md: cap every paid run). Every model call
// the scorer actually makes (the judge, the second judge, the card check, plain Claude) is priced
// from its token counts and added to a running total; remembered answers make no call and cost
// nothing. Once the total reaches MAX_USD, the next call isn't made: scoring stops the way it does
// when credit runs out, and every answer so far stays remembered, so a rerun with a higher cap
// only pays for the rest. Calls already in flight finish, so the total can pass the cap by a few
// calls' worth.
//
//   MAX_USD=5      the default; MAX_USD=none turns the cap off (say why in the PR or log).
import { modelCallCostUsd, type ModelUsage } from "@/lib/trace/requestTrace";
import { StopScoringError } from "./errors";

export const DEFAULT_SCORING_MAX_USD = 5;

export class SpendLimitError extends StopScoringError {}

export function scoringLimit(raw = process.env.MAX_USD): number {
  const v = (raw ?? "").trim();
  if (v === "") return DEFAULT_SCORING_MAX_USD;
  if (v === "none") return Infinity;
  const n = Number(v);
  if (!(n > 0)) throw new Error(`MAX_USD="${v}" must be a positive number of dollars, or none`);
  return n;
}

let spent = 0;
let unpriced = 0;

// Called just before a paid call: refuses it once the cap is reached.
export function beforePaidCall(what: string, limit = scoringLimit()): void {
  if (spent >= limit) {
    throw new SpendLimitError(`${what} not made: the spend cap is reached ($${spent.toFixed(2)} this scoring, MAX_USD=${limit}). Answers so far are remembered; rerun with a higher MAX_USD to finish.`);
  }
}

// Called after every paid call, retries and refused answers included: they're billed too.
export function recordPaidCall(model: string, usage: ModelUsage | undefined): void {
  const usd = modelCallCostUsd(model, usage);
  if (usd === null) unpriced++;
  else spent += usd;
}

export function spendSummary(limit = scoringLimit()): string {
  const cap = limit === Infinity ? "no cap" : `cap $${limit.toFixed(2)}`;
  const gaps = unpriced ? ` · ${unpriced} calls couldn't be priced (model missing from lib/ai/models.ts)` : "";
  return `$${spent.toFixed(2)} this scoring (${cap})${gaps}`;
}

export function resetSpend(): void {
  spent = 0;
  unpriced = 0;
}
