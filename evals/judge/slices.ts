// Slices of a held-out run (decision 3.28; plan in docs/quality/test-readers-v2-plan.md): good+
// share by doorway and by difficulty, from the readers' tags. A slice with fewer than SLICE_MIN
// readers is folded into "smaller slices", so no slice can point to one reader. Slices feed the
// written read; the verdict comes from the totals alone.
import { runStats, type ScoredRun } from "./scorecard";

export const SLICE_MIN = 5;

interface Tagged { id: string; tags?: { doorway?: string; difficulty?: string } }

const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0);

function sliceBy(run: ScoredRun, tagOf: (id: string) => string | undefined, label: string): string[] {
  const groups = new Map<string, ScoredRun["cases"]>();
  for (const c of run.cases) {
    const k = tagOf(c.id) ?? "untagged";
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  const big = [...groups.entries()].filter(([, cs]) => cs.length >= SLICE_MIN).sort(([a], [b]) => a.localeCompare(b));
  const small = [...groups.values()].filter((cs) => cs.length < SLICE_MIN).flat();
  const line = (name: string, cs: ScoredRun["cases"]) => {
    const s = runStats({ ...run, cases: cs });
    return `  ${label} ${name}: ${pct(s.relGood, s.picks)}% good+ (${cs.length} readers)`;
  };
  const out = big.map(([k, cs]) => line(k, cs));
  // Folded together; if even the fold is under the minimum, it isn't shown on its own.
  if (small.length >= SLICE_MIN) out.push(line("smaller slices together", small));
  else if (small.length) out.push(`  ${label}: ${small.length} readers in slices under ${SLICE_MIN}, counted in the totals only`);
  return out;
}

export function sliceLines(run: ScoredRun, cases: Tagged[]): string[] {
  const tags = new Map(cases.map((c) => [c.id, c.tags ?? {}]));
  return [
    `Slices for ${run.name} (read alongside the totals, never as the verdict):`,
    ...sliceBy(run, (id) => tags.get(id)?.doorway, "doorway"),
    ...sliceBy(run, (id) => tags.get(id)?.difficulty, "difficulty"),
  ];
}
