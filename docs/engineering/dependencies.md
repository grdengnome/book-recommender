# Dependencies: how updates work, and what we're holding back

> **Status:** Living. Update the held-back table whenever we decline or defer an upgrade.

## How updates arrive

Dependabot (`.github/dependabot.yml`, decision 11.11) opens PRs to update the outside packages the app uses:

| Kind | When | How it arrives |
|---|---|---|
| **Security fixes** | As soon as a fix for a known vulnerability is published | Grouped: one PR per run. Never blocked by the rules below |
| **Routine library updates** (minor and patch) | Weekly, Mondays | One grouped PR |
| **GitHub Actions updates** | Monthly | One grouped PR, including major versions (low risk for actions) |
| **Major versions of app libraries (npm)** | Never automatic | Upgraded deliberately, in our own PR, with a reason recorded below |

**"Never blocked" means the ignore and grouping rules never hold a security fix back. It doesn't mean merge on sight.** A Dependabot security PR gets the same check as a manual fix (step 4 below): if the fixed version is under about 7 days old, wait until it is, unless the risk is real for us. Missing provenance alone doesn't hold a fix (it never arrives later); without it, also check the version is a known publisher's normal release, not one of a burst. A red `audit` check from a dev-only advisory that can't affect us (for example, Windows-only while CI runs on Linux) can wait. Example: #62, cross-spawn, held until Dec 6, 2026 (sweep finding S29).

Grouping of security fixes is set in `.github/dependabot.yml`, and the repo's **Grouped security updates** setting is also on (turned on Nov 24, 2026, so the first regrouping happened right away); the config file's rules decide how updates are grouped.

Every update PR gets the normal checks and a light review before merging. Nothing yet sends a real request to a PR's preview before merge; a smoke test on previews is planned alongside live monitoring, before the friend test (see the plan). Updates to Next.js get extra care: this project's Next.js version has breaking changes from older ones (see `AGENTS.md`), so read its upgrade notes first.

## The package audit check

Every PR and push to main runs `npm audit --audit-level=high` as a separate `audit` job (decision 11.12). It doesn't block merging.
- **Red with a list of vulnerabilities:** fix it by urgency level, using the method below.
- **Red with an error and no list:** npm's audit service was unreachable, which happens even when npm's status page is green. Re-run the job; it isn't a finding.

## When Dependabot says it "cannot update to the required version"

This happens when the vulnerable package is buried inside another one that only accepts the old version. Dependabot's security fixes only bump the vulnerable package itself, so they fail. The fix is to update the package that holds it, if its allowed range already includes a version that uses the fixed one. That's a lock-file-only change.

1. Run `npm ls <package>` and find the package directly above the vulnerable one. That's the one that pins the old version. It may be nested inside the package you'll actually update (here `@typescript-eslint/typescript-estree`, inside `typescript-eslint`).
2. Check that a newer version of that package needs the fixed version (`npm view <package>@latest dependencies`). Then check that its top-level parent's allowed range, set by whatever depends on it (here `eslint-config-next` allows `typescript-eslint` ^8.56), includes that newer version.
3. Run `npx npm@11 update <top-level package>`. Use the same npm major version that wrote the lock file: an older npm silently drops the platform labels (`libc`) from some entries.
4. Confirm the result:
   - `npm audit` is clean
   - only developer packages changed (`npm ls --omit=dev` is unchanged)
   - `npm run check` passes
   - small neighbouring packages that `npm update` also bumped within their ranges (here `ignore` and `semver`) are noted in the PR
   - any brand-new version (published in about the last 7 days) is a known package, ideally with npm provenance. Age: `npm view <package> time`. Provenance: `npm view <package>@<version> dist.attestations`, the check mark on the package's npmjs.com page, or `npm audit signatures` after install ([npm docs](https://docs.npmjs.com/viewing-package-provenance/)).

The first case was Nov 29, 2026: alert #48 (`minimatch`, through `typescript-eslint`). It was fixed by updating `typescript-eslint` from 8.62 to 8.74. The same PR updated `zod` (a high-severity audit warning, also linter-only). No app package changed.

## Held-back upgrades

Packages we're deliberately not upgrading yet. Each has a reason and a trigger to revisit it.

| Package | We're on | Held back from | Why | Revisit when | Since |
|---|---|---|---|---|---|
| `typescript` | 5.x | 7.x | A major rewrite; our linting tools aren't compatible yet (the Dependabot PR failed the lint step and the Vercel build) | The linter (typescript-eslint) supports TypeScript 7; upgrade in a planned PR | Nov 24, 2026 (PR #41 closed) |
| `@types/node` | 22.x | 26.x | These type definitions should match the Node version the app runs on (Node 22, per `.github/workflows/checks.yml`) | We upgrade Node itself | Nov 24, 2026 (PR #40 closed) |
