// Every CLAUDE.md stays true (decision 11.15). Each session trusts these files, so a stale line
// misleads quietly; this test fails the build instead. It checks the mechanical facts only:
// whether a line is still *wise* is for the Docs and knowledge expert (11.14) and the
// checkpoint read-through.
//
// Checks, for the root CLAUDE.md and every folder CLAUDE.md:
// - every path or file name in backticks exists (relative to the repo, or found inside the
//   file's own folder for a bare name like `slots.ts`)
// - every setting in backticks (UPPER_CASE) is documented in .env.example or a runner README
// - every decision number cited exists in docs/decisions.md and isn't superseded
// - every bullet under "Temporary guardrails" says when it ends ("Until:")
// - the root file stays within its line budget
// And for every living doc: no decision it cites is superseded. Dated logs (progress, eval,
// panel, results, escaped bugs) and the archive are history and are exempt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT_LINE_BUDGET = 150;
const SKIP_DIRS = new Set(["node_modules", ".git", ".next", ".local"]);
const HISTORY_DOCS = new Set([
  "docs/progress-log.md",
  "docs/quality/eval-log.md",
  "docs/quality/expert-panel-log.md",
  "docs/quality/results-history.md",
  "docs/quality/escaped-bugs.md",
]);

function walk(dir: string, keep: (rel: string) => boolean, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, keep, out);
    else {
      const rel = path.relative(ROOT, full).split(path.sep).join("/");
      if (keep(rel)) out.push(rel);
    }
  }
  return out;
}

const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");
const claudeFiles = walk(ROOT, (rel) => path.basename(rel) === "CLAUDE.md");

// --- decisions: which exist, and which are superseded -------------------------------------
const decisionsText = read("docs/decisions.md");
const decisions = new Map<string, boolean>(); // number -> superseded?
for (const block of decisionsText.split(/^### /m).slice(1)) {
  const match = /^(\d+\.\d+) (.*)$/m.exec(block);
  if (!match) continue;
  const superseded = /\(superseded\)/i.test(match[2]) || /^\*\*Superseded\*\*/m.test(block);
  decisions.set(match[1], superseded);
}

// --- settings documented somewhere a person would look -------------------------------------
const settingsDocs = [".env.example", "evals/README.md", "tests/README.md"].map(read).join("\n");

function backticked(text: string): string[] {
  return [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
}

function looksLikePath(s: string): boolean {
  if (/[\s<>{}*|=]/.test(s) || s.startsWith("@") || s.startsWith("http") || s.startsWith("/")) return false; // "/security-review" is a command
  return /\//.test(s) || /\.(md|ts|mts|mjs|tsx|json|yml|yaml)$/.test(s);
}

function pathExists(p: string, fileDir: string): boolean {
  if (p.startsWith(".local/") || p === ".env.local") return true; // gitignored by design
  const clean = p.replace(/\/$/, "");
  if (existsSync(path.join(ROOT, clean)) || existsSync(path.join(ROOT, fileDir, clean))) return true;
  if (!clean.includes("/")) return walk(path.join(ROOT, fileDir), (rel) => path.basename(rel) === clean).length > 0;
  return false;
}

function citedDecisions(text: string): string[] {
  // Decision numbers appear bare ("(14.3)", "| 5.6 |") as well as after "decision". Section
  // references ("§12", "spec §4b") and version-like numbers inside words are not decisions.
  return [...text.matchAll(/(?<![\d.§\w])(\d{1,2}\.\d{1,2})(?![\d.]\d|\w)/g)].map((m) => m[1]);
}

for (const file of claudeFiles) {
  const text = read(file);
  const dir = path.dirname(file);

  test(`${file}: every path it names exists`, () => {
    const missing = backticked(text).filter(looksLikePath).filter((p) => !pathExists(p, dir));
    assert.deepEqual(missing, [], `${file} names paths that don't exist`);
  });

  test(`${file}: every setting it names is documented`, () => {
    const settings = backticked(text)
      .map((s) => s.split("=")[0])
      .filter((s) => /^[A-Z][A-Z0-9_]{3,}$/.test(s) && !s.startsWith("AI_SLOT_<"));
    const missing = settings.filter((s) => !new RegExp(`\\b${s}\\b`).test(settingsDocs));
    assert.deepEqual(missing, [], `${file} names settings missing from .env.example and the runner READMEs`);
  });

  test(`${file}: every decision it cites exists and isn't superseded`, () => {
    const cited = [...new Set(citedDecisions(text))];
    const unknown = cited.filter((d) => !decisions.has(d));
    const superseded = cited.filter((d) => decisions.get(d) === true);
    assert.deepEqual(unknown, [], `${file} cites decisions that don't exist`);
    assert.deepEqual(superseded, [], `${file} cites superseded decisions`);
  });
}

test("the root CLAUDE.md stays within its line budget", () => {
  const lines = read("CLAUDE.md").split("\n").length;
  assert.ok(lines <= ROOT_LINE_BUDGET, `CLAUDE.md is ${lines} lines; the budget is ${ROOT_LINE_BUDGET}. Prune or move detail to a folder file.`);
});

test("every temporary guardrail says when it ends", () => {
  const section = /^## Temporary guardrails\n([\s\S]*?)(?=^## )/m.exec(read("CLAUDE.md"));
  assert.ok(section, "the root CLAUDE.md has a Temporary guardrails section");
  const bullets = section[1].split("\n").filter((l) => l.startsWith("- "));
  assert.ok(bullets.length > 0);
  const open = bullets.filter((b) => !/\*Until:\*/.test(b));
  assert.deepEqual(open, [], "a temporary guardrail without an end condition reads as permanent");
});

test("living docs cite no superseded decision", () => {
  const living = walk(ROOT, (rel) => rel.endsWith(".md") && (rel.startsWith("docs/") || rel.startsWith(".claude/")))
    .filter((rel) => rel !== "docs/decisions.md" && !rel.startsWith("docs/archive/") && !HISTORY_DOCS.has(rel));
  const found: string[] = [];
  for (const rel of living) {
    for (const m of read(rel).matchAll(/[Dd]ecisions? ((?:\d+\.\d+(?:[–-]\d+\.\d+)?(?:, | and | or )?)+)/g)) {
      for (const d of m[1].match(/\d+\.\d+/g) ?? []) if (decisions.get(d) === true) found.push(`${rel}: decision ${d}`);
    }
  }
  assert.deepEqual(found, [], "these docs cite a decision that was later superseded; point them at the newer one");
});
