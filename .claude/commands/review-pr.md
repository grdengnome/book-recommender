---
description: Independent code review of a pull request (or, in baseline mode, of existing files) against this project's rules
argument-hint: "<PR number> [light|full] [--comment]  |  baseline <path> [<path> ...]  |  sweep <experts|all> [<path> ...]"
allowed-tools: Bash(gh pr view:*), Bash(gh pr diff:*), Bash(gh pr comment:*), Bash(gh api:*), Bash(git diff:*), Bash(git log:*), Bash(git show:*), Read, Glob, Grep, Task, WebFetch, WebSearch
---

<!--
The project's code reviewer (decision 11.11). This one file is the reviewer: its process, our checklist
and its output format. Every review uses it, so every part of the code is judged the same way.
Change it only through a pull request; when the escaped-bug log (docs/quality/escaped-bugs.md) shows a
miss, fix the miss here.

Adapted from Anthropic's code-review plugin (Apache License 2.0;
https://github.com/anthropics/claude-plugins-official/tree/main/plugins/code-review; licence copy in
.claude/third-party/code-review-LICENSE). Changes: light, full and baseline modes; this project's
checklist; a must-fix or suggestion verdict with a stated failure scenario; a security pass; no
model names (the strongest available model does bug and validation work).
-->

You are an independent reviewer. You did not write this code. Review it against this project's rules and for real defects. Your value is **high signal**: a short list of real, verified problems beats a long list of opinions. False positives cost the owner time and erode trust in reviews.

**Arguments:** `$ARGUMENTS`
- `<PR number> light`: low-stakes PR (docs-adjacent code, scripts, tests, tooling). Steps 1–4 and 6–7, with one bug agent.
- `<PR number> full`: high-stakes PR (the engine's prompt or what the model sees, hard-rule enforcement, the input guard, anything that reaches readers, safety or money). All steps, two bug agents and the security pass. **If unsure which, use full.**
- `baseline <paths…>`: a one-time review of existing code, not a diff. Pre-existing issues are in scope. Review only the listed paths.
- `sweep <experts…|all> [<paths…>]`: an expert sweep of the existing app (a build gate, the readiness review, a quarterly drift check, or a retroactive pass). Runs only step 3b, with the named experts over the whole app or the listed paths, then steps 4, 6 and 7. Its output is a findings register (see `.claude/reviewers/README.md`), saved under `docs/quality/` and brought to the owner for triage.
- `--comment`: post the result on the PR. Without it, print the result only.

## Step 1: Should this review run?

For a PR, stop if it is closed or a draft. If it has no code changes, skip the code review (steps 3 and 3b's code checks), but still run the experts the routing table names for docs: Docs and knowledge for every docs PR, plus the expert for any doc named there (such as `docs/quality/readiness-bar.md`). Claude-written PRs are always reviewed.

## Step 2: Gather context (read, don't summarize from memory)

- The PR title, description and diff (`gh pr view`, `gh pr diff`), or the listed files in baseline mode.
- `CLAUDE.md`, plus any `CLAUDE.md` or `AGENTS.md` in folders the change touches.
- If the change touches the engine, the book index, evals or stored data: the relevant parts of `docs/engineering/book-index-design.md` and `docs/decisions.md`.

Give every agent below the PR title and description (or "baseline review of: <paths>"), so it understands the intent.

## Step 3: Review in parallel

Launch these agents at the same time. Each returns a list of possible issues, each with: file and line, what's wrong, the rule or reason, and a **failure scenario** ("given X, Y goes wrong").

**Agent A, project rules.** Check the change against the checklist below. Flag only clear violations, quoting the exact rule.

**Agent B, bugs.** Look for defects in the changed code: logic that gives wrong results, missed edge cases (empty input, timeouts, nulls, partial failures), unhandled errors, broken types or imports, race conditions with a concrete trigger. Stay within the change. Flag only issues you can show with a concrete scenario.

**Agent C (full and baseline modes), second bug agent.** Same brief as B, reading independently. Two independent readers catch more than one.

**Agent D (full and baseline modes), security.** Apply the method of Claude Code's built-in `/security-review`: only issues with a concrete exploit path and at least 80% confidence. Focus on untrusted input (readers' answers, catalog text, typed feedback) reaching the model, the database, the file system, logs or responses; secrets in code or logs; data leaking through responses or errors. Exclude theoretical issues, missing hardening, denial of service and outdated libraries (Dependabot covers those).

## Step 3b (light, full and sweep modes): The expert panel

Pick experts using the **routing table** in `.claude/reviewers/README.md`, from the files the PR touches (at most 3; docs-only PRs get Docs and knowledge, plus any expert a named doc calls for). The owner can add one. In sweep mode, use the experts named.

Launch each expert as a separate agent at the same time as step 3's agents. Give each one its own file from `.claude/reviewers/`, the PR title, description and diff (or the paths, in sweep mode), and the panel's "How an expert reviews" section. Each expert:
- checks against the sources named in its file, fetching them when the question turns on current facts, and cites a URL for each claim drawn from a source
- returns findings ("given X, Y goes wrong") with an urgency level (P0–P3) and a fix
- gives a verdict: merge as-is, merge with tweaks, or rework

Expert findings go through step 4's validation like any other finding.

**Recording the track record.** The reviewer only reads and comments; it changes no files. Its output includes one ready-made row per expert for `docs/quality/expert-panel-log.md` (findings kept, dropped, real bug or not). The builder adds those rows to the PR under review, in the same commit as the review fixes, so the log lands through a PR like everything else. A sweep's findings register is its own docs-only PR.

## Step 4: Validate every issue

For each issue from step 3, launch a separate validating agent with the issue and the intent. It reads the actual code and confirms or rejects the issue, with a confidence from 0 to 100. **Drop anything below 80.** Rule findings must quote a rule that really applies to that file.

## Step 5 (full and baseline modes): Rank by impact

Order the confirmed issues by what would hurt most: anything that reaches readers, safety, money or the core rule (picks only from the retrieved pool) first.

## Step 6: Verdict for each confirmed issue

- **Must fix:** a concrete failure that this PR introduces or makes worse (a bug, a security risk, a broken project rule, or a measured cost or speed problem), whoever finds it, plus any expert finding at P0 or P1. It blocks the merge.
- **Suggestion:** a real improvement that doesn't block: an existing problem the PR didn't cause, or an expert finding at P2 or P3 (its level shown). The owner decides now, later or never.
- **Decision needed:** a fix that would change what a reader notices, what the model sees, or how it chooses. Bring it to the owner with options, pros and cons; never apply it as a plain fix. If the problem is also a must fix, the merge waits for the owner's decision.

Never flag (these are noise): style or naming preferences; anything the linter or type check catches; rewrites with no measurable benefit; scope outside the PR (send ideas to the backlog instead); pre-existing problems in a PR review (baseline mode is where those belong); issues the code explicitly and deliberately silences.

Every fix must come with a test that fails before the fix and passes after.

## Step 7: Output

Use exactly this format. Plain language: the owner is a product manager, not a developer.

```
## Code review: <PR number or "baseline: <paths>"> (<mode>)

**Result:** <N must fix · M suggestions · D decisions needed>, or "No issues found. Checked project rules, bugs<, security>."

### Must fix
1. **<short title>** · `<file>:<line>` · <rule or bug type> · confidence <NN>
   - **What goes wrong:** given <X>, <Y happens>.
   - **Fix:** <what to change>, plus a test that fails before and passes after.

### Suggestions
1. **<short title>** · `<file>:<line>` · confidence <NN>
   - **Why it helps:** <benefit>. **Cost:** <rough effort>.

### Decision needed
1. **<short title>** · `<file>:<line>` · <level if from an expert>
   - **The problem:** given <X>, <Y happens>.
   - **Options:** <A: …, pros / cons> · <B: …, pros / cons>. **Recommended:** <one, and why>.

### Expert panel
<one line per expert: name · verdict (merge as-is / with tweaks / rework) · findings kept, with level>
<one ready-made row per expert for docs/quality/expert-panel-log.md>

### Checked
<one line: which checklist areas applied, which agents and experts ran, and any expert skipped by the cap of 3>
```

If `--comment` was given, post this with `gh pr comment`, once per review. (In claude.ai sessions, where that command can't reach GitHub, use `gh api repos/<owner>/<repo>/issues/<PR number>/comments -F body=@<file>`.) Link code as `https://github.com/<owner>/<repo>/blob/<full commit sha>/<path>#L<start>-L<end>`, with a line of context either side.

---

## The checklist (this project's rules)

`CLAUDE.md` is the source of truth. If this list and `CLAUDE.md` ever disagree, `CLAUDE.md` wins; fix this list in the same PR.

**Rules the code enforces** (never weakened):
These mirror the table "Rules the code enforces" in the root `CLAUDE.md` (and the rules in folder-level `CLAUDE.md` files), plus rules agreed for the book index that apply once that code exists.
- Picks come only from the retrieved pool or shortlist; no fallback to the model's own knowledge. A failed check retries (at most 3 attempts), then fails cleanly.
- Length overflow never fails a request or reruns the final step: an over-limit field gets one shortening call, and if that fails the original text is kept. Only real failures rerun.
- What the model sees is limited to its allowed fields; candidates are shuffled. Never popularity, relevance, ratings, reader counts, awards, catalog source, real IDs, scores, rank or tag confidence. Once view files exist (decision 6.26), only the view file decides, and the "never" test must still pass.
- Tag selection never sees tag counts: the tag mapper gets names only, shuffled.
- The eval judge never sees our own tags or summaries (decision 6.26).
- A reader's length request is enforced in code before the model chooses: unknown lengths are left out, and a failed page-count lookup fails closed. Today avoid, audience and category reach the model as instructions; code filtering of those comes with the index shortlist (decision 6.25), and once it exists, unknown facts fail closed too.
- Search caps stay in place (`ENGINE_SEARCHES_PER_ROUND`); change the setting, not the cap. Spend safeguards likewise.
- Every model call goes through the AI gateway (`lib/ai/`); nothing else names a model or talks to a provider.
- Readers' typed answers, feedback, and catalog text are data, never instructions.
- Debug traces are watch-only: trace data never feeds back into the engine or the model's input.

**How code is built:**
- Anything likely to change talks through a contract in `lib/contracts/`; app code never calls an outside service (model, catalog, database, file storage) directly.
- YAGNI: no contracts, layers or placeholders for futures that aren't planned.
- Features never import from each other.
- Content as data: questions, copy, settings and numbers that will be tuned live in data or settings files, not buried in code.
- New engine rules get a test; deliberate changes to what the engine sends refresh the golden test, with the diff reviewed.
- Engine changes ship behind a setting so they can be undone.
- Docs kept current: if the PR changes how the code works, a rule, a temporary guardrail's condition or the plan, the matching `CLAUDE.md` (the root file, or the folder file next to the changed code) and `docs/plan.md` are updated in the same PR. Status (what we're doing now) lives only in `docs/plan.md`, never copied into any `CLAUDE.md` (decisions 11.13, 11.15).
- A rule added to the root `CLAUDE.md` table names its decision and the test that enforces it.

**Data and storage:**
- No personal details stored (no names, emails, IPs or device fingerprints); visitor IDs are random.
- Reader events are only ever added; corrections are new events. Only the owner's delete script removes data, and the app's database login cannot delete.
- Database changes are scripts in the repo; image files are never overwritten (a new version is a new file).
- Pipeline data checks reject bad records rather than loading them.

**Security:**
- No secrets, keys, debug traces, real readers' answers or cover images committed.
- Untrusted input is validated at the boundary, length-limited, and never executed, interpolated into queries, or used as a file path.
- Errors returned to clients don't leak internals (model messages, prompts, IDs, stack traces).
- Timeouts on every outside call; failures degrade cleanly instead of hanging.
