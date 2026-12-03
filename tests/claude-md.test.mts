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
// Plus: tests/README.md lists every test file, and the docs map links every README and
// CLAUDE.md that lives next to the code (sweep findings S16 and S19).
// And for every doc whose status is "Living": no decision it cites is superseded. Append-only
// logs (*-log.md, escaped-bugs.md), "Reference" docs and the archive record history, so
// they're exempt.
// Supersession is read from the marker on the old entry ("(superseded)" in its title, or a
// line starting "**Superseded**"); a check below makes sure every "Supersedes N.N" in a newer
// entry has that marker, so a forgotten marker fails the build instead of hiding drift.
// Files come from `git ls-files`, so the test sees exactly what GitHub checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT_LINE_BUDGET = 150;
// Tracked files only: worktrees, scratch folders and anything gitignored are left out.
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean);

const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");
const claudeFiles = tracked.filter((rel) => path.basename(rel) === "CLAUDE.md");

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
  if (!clean.includes("/")) {
    const prefix = fileDir === "." ? "" : `${fileDir}/`;
    return tracked.some((rel) => rel.startsWith(prefix) && path.basename(rel) === clean);
  }
  return false;
}

function citedDecisions(text: string): string[] {
  // A decision number is read only where we cite one: after "(", "| ", ", ", "and " or
  // "decision(s) ". Prices ("$0.40"), durations ("0.5 seconds") and versions ("Node 22.6",
  // "Haiku 4.5") don't sit in those positions, so they're never mistaken for decisions.
  const re = /(?:\(|\| |, |\band |\bdecisions? )(\d{1,2}\.\d{1,3})(?![\d.]\d|\w)/g;
  const found: string[] = [];
  for (const m of text.matchAll(re)) found.push(m[1]);
  // A list such as "(5.3, 5.8, 6.26)" is caught item by item by the ", " position.
  return found;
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
  const lines = read("CLAUDE.md").replace(/\n$/, "").split("\n").length;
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

test("every \"Supersedes N.N\" points at an entry marked superseded", () => {
  const unmarked = [...decisionsText.matchAll(/\bSupersedes (\d+\.\d+)/g)].map((m) => m[1]).filter((d) => decisions.get(d) !== true);
  assert.deepEqual(unmarked, [], "mark the old entry: \"(superseded)\" in its title, or a line starting **Superseded** (docs/engineering/repo-guide.md)");
});

test("living docs cite no superseded decision", () => {
  // Append-only logs record what was true then, so their old citations stay as written.
  const isLog = (rel: string) => rel.endsWith("-log.md") || rel.endsWith("/escaped-bugs.md");
  const living = tracked.filter((rel) => rel.endsWith(".md") && rel !== "docs/decisions.md" && !isLog(rel) && /^> \*\*Status:\*\* Living/m.test(read(rel)));
  assert.ok(living.length > 10, "the living-doc scan found the docs");
  const found: string[] = [];
  for (const rel of living) {
    for (const m of read(rel).matchAll(/[Dd]ecisions? ((?:\d+\.\d+(?:[–-]\d+\.\d+)?(?:, | and | or )?)+)/g)) {
      for (const d of m[1].match(/\d+\.\d+/g) ?? []) if (decisions.get(d) === true) found.push(`${rel}: decision ${d}`);
    }
  }
  assert.deepEqual(found, [], "these docs cite a decision that was later superseded; point them at the newer one");
});

test("tests/README.md lists every test file", () => {
  const readme = read("tests/README.md");
  const missing = tracked
    .filter((rel) => /^tests\/[^/]+\.test\.mts$/.test(rel))
    .map((rel) => path.basename(rel))
    .filter((name) => !readme.includes(`\`${name}\``));
  assert.deepEqual(missing, [], "add a row to tests/README.md saying what each of these protects");
});

test("the docs map links every README and CLAUDE.md next to the code", () => {
  const map = read("docs/README.md");
  const missing = tracked
    .filter((rel) => /(^|\/)(README|CLAUDE)\.md$/.test(rel))
    .filter((rel) => rel !== "README.md" && rel !== "docs/README.md")
    // Linked means a link straight to the file, or to its folder itself (as `prototypes/` is).
    // Any other link that merely passes through the folder doesn't count.
    .filter((rel) => !map.includes(`](../${rel})`) && !map.includes(`](../${path.dirname(rel)}/)`));
  assert.deepEqual(missing, [], "add these to docs/README.md (\"Next to the code\")");
});
