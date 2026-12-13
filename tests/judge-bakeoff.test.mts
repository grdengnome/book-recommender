// The judge bake-off (docs/quality/judge-bakeoff-plan.md, frozen Dec 12): versions B and C use
// exactly the wording the plan froze, pairwise scoring follows the plan, and the pass marks fail
// when they should (planted cases).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SHARPER_INSTRUCTIONS } from "../evals/judge/judge";
import { DISLIKES_GUIDANCE, PAIR_QUESTION, PAIR_VERSION, pairMessage, pairPointFromOrders } from "../evals/judge/pairwise";
import { judgeSets } from "../evals/real-readers/sample";
import { accuracyFromPoints, confirmVerdict, pairedDifferenceFromPoints, screenVerdict, type ArmResult } from "../evals/real-readers/score";

const plan = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "docs", "quality", "judge-bakeoff-plan.md"), "utf8");
// The plan quotes each frozen text as a "  > " block.
const quoted = (startsWith: string) => {
  const lines = plan.split("\n");
  const i = lines.findIndex((l) => l.trim().startsWith(`> ${startsWith}`));
  const out: string[] = [];
  for (let j = i; j < lines.length && lines[j].trim().startsWith(">"); j++) out.push(lines[j].trim().replace(/^> ?/, ""));
  return out.join("\n");
};

test("version B's instructions are exactly the text the plan froze", () => {
  assert.equal(SHARPER_INSTRUCTIONS, quoted("Relevance, more precisely"));
});

test("version C's question is exactly the text the plan froze, and it shows both books' facts", () => {
  assert.equal(PAIR_QUESTION, quoted("Which of these two books"));
  const facts = { status: "found" as const, found: true, subjects: ["S"], tags: [], description: "D", hardcoverReaders: 5 };
  const m = pairMessage("BRIEF", { title: "X", author: "Ax", facts }, { title: "Y", author: "Ay", facts });
  assert.match(m, /^The reader's brief:\nBRIEF\n\nBook A: "X" by Ax\n/);
  assert.match(m, /Book B: "Y" by Ay\n/);
  assert.match(m, /Hardcover readers: 5/); // the same facts today's judge sees
});

test("pairwise scoring: both orders pick the loved book = 1, both the disliked = 0, a contradiction = ½", () => {
  // Order 1 shows loved as A; order 2 shows loved as B.
  assert.deepEqual(pairPointFromOrders("A", "B"), { point: 1, contradiction: false });
  assert.deepEqual(pairPointFromOrders("B", "A"), { point: 0, contradiction: false });
  assert.deepEqual(pairPointFromOrders("A", "A"), { point: 0.5, contradiction: true }); // always picks the first shown
  assert.deepEqual(pairPointFromOrders("B", "B"), { point: 0.5, contradiction: true });
});

test("books go to the judge in sets of 3, D3b's two sets unchanged, larger readers in more sets", () => {
  const six = judgeSets("r", ["L1", "L2", "L3"], ["D1", "D2", "D3"]);
  assert.deepEqual(six.map((s) => s.length), [3, 3]);
  const twelve = judgeSets("r", ["L1", "L2", "L3", "L4", "L5", "L6"], ["D1", "D2", "D3", "D4", "D5", "D6"]);
  assert.deepEqual(twelve.map((s) => s.length), [3, 3, 3, 3]);
  assert.equal(new Set(twelve.flat().map((s) => s.book)).size, 12);
  assert.deepEqual(judgeSets("r", ["L1", "L2", "L3", "L4"], ["D1", "D2", "D3"]).map((s) => s.length), [3, 3, 1]);
});

const arm = (right: number[][], wrong: number[][] | null): ArmResult => {
  const flat = right.flat();
  return {
    accuracy: accuracyFromPoints(right),
    ties: flat.filter((p) => p === 0.5).length / flat.length,
    paired: wrong ? pairedDifferenceFromPoints(right, wrong) : null,
  };
};
const control = accuracyFromPoints(Array.from({ length: 30 }, () => [1, 0.5, 0]));

test("the screen: a version that personalizes advances; one that doesn't, or ties a lot, doesn't (planted)", () => {
  const good = arm(Array.from({ length: 15 }, () => [1, 1, 0]), Array.from({ length: 15 }, () => [1, 0, 0]));
  assert.equal(screenVerdict(good, control).advances, true);
  // Same score with any profile: no personalization.
  const same = arm(Array.from({ length: 15 }, () => [1, 1, 0]), Array.from({ length: 15 }, () => [1, 1, 0]));
  assert.equal(screenVerdict(same, control).advances, false);
  // Personalizes, but ties a third of the time.
  const tied = arm(Array.from({ length: 15 }, () => [1, 0.5, 1]), Array.from({ length: 15 }, () => [0.5, 0.5, 0]));
  assert.equal(screenVerdict(tied, control).advances, false);
  // For pairwise (C), the same ½s are contradictions: reported, not held to the tie bar (amendment 3).
  assert.equal(screenVerdict(tied, control, true).advances, true);
  // Without a wrong-reader check there's nothing to read.
  assert.equal(screenVerdict(arm([[1, 1, 1]], null), control).advances, null);
});

test("the confirmation needs the right-vs-wrong range above zero, not just a positive average (planted)", () => {
  const flatA = arm(Array.from({ length: 30 }, () => [1, 0.5, 0, 1, 0.5, 1]), Array.from({ length: 30 }, () => [1, 0.5, 0, 1, 0.5, 1]));
  const clear = arm(Array.from({ length: 30 }, () => [1, 1, 1, 0, 1, 1]), Array.from({ length: 30 }, () => [1, 0, 0, 0, 1, 0]));
  assert.equal(confirmVerdict(clear, flatA).confirmed, true);
  assert.equal(confirmVerdict(clear, flatA).controlAlsoPersonalizes, false);
  // If today's judge also personalizes, that's flagged: replacing it becomes Grim's call (amendment 2).
  assert.equal(confirmVerdict(clear, clear).controlAlsoPersonalizes, true);
  // A winner more than 5 points below today's judge on the same pairs isn't confirmed (amendment 2).
  const strongA = arm(Array.from({ length: 30 }, () => [1, 1, 1, 1, 1, 1]), Array.from({ length: 30 }, () => [1, 1, 1, 1, 1, 1]));
  assert.equal(confirmVerdict(clear, strongA).confirmed, false);
  // A small average gap carried by a few readers: the range includes zero.
  const noisy = arm(
    Array.from({ length: 30 }, (_, i) => (i < 3 ? [1, 1, 1] : i < 6 ? [0, 0, 1] : [1, 1, 0])),
    Array.from({ length: 30 }, (_, i) => (i < 3 ? [0, 0, 0] : i < 6 ? [1, 1, 1] : [1, 1, 0])),
  );
  assert.equal(confirmVerdict(noisy, flatA).confirmed, false);
  assert.equal(confirmVerdict(arm([[1, 1, 1]], [[0, 0, 0]]), flatA).confirmed, null); // too few readers
});

// --- Version D, the final attempt (docs/quality/judge-hybrid-plan.md, frozen Dec 13) -------------
const hybridPlan = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "docs", "quality", "judge-hybrid-plan.md"), "utf8");

test("version D's added guidance is exactly the text the hybrid plan froze", () => {
  const lines = hybridPlan.split("\n");
  const i = lines.findIndex((l) => l.trim().startsWith("> Being in the same genre"));
  const quotedText: string[] = [];
  for (let j = i; j < lines.length && lines[j].trim().startsWith(">"); j++) quotedText.push(lines[j].trim().replace(/^> ?/, ""));
  assert.equal(DISLIKES_GUIDANCE, quotedText.join("\n"));
});

test("version C's prompt is unchanged by D, so its remembered answers still apply", () => {
  assert.equal(PAIR_VERSION, "9f9ff86a6c"); // the fingerprint C ran with in the Dec 12 bake-off
});
