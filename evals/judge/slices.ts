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
  // Groups of 5+ are shown. Smaller groups are merged together and, if that's still under 5, into the
  // smallest shown group too, so nothing can be worked out by subtracting from the totals. With no
  // group of 5+, the dimension isn't sliced at all.
  const big = [...groups.entries()].filter(([, cs]) => cs.length >= SLICE_MIN).sort(([a], [b]) => a.localeCompare(b));
  const smallNames = [...groups.keys()].filter((k) => groups.get(k)!.length < SLICE_MIN).sort();
  const small = smallNames.flatMap((k) => groups.get(k)!);
  const line = (name: string, cs: ScoredRun["cases"]) => {
    const s = runStats({ ...run, cases: cs });
    return `  ${label} ${name}: ${pct(s.relGood, s.picks)}% good+ (${cs.length} readers)`;
  };
  if (!big.length) return [`  ${label}: no group has ${SLICE_MIN}+ readers, so not sliced`];
  if (small.length && small.length < SLICE_MIN) {
    const smallest = big.reduce((m, g) => (g[1].length < m[1].length ? g : m));
    smallest[0] = `${smallest[0]} + ${smallNames.join(" + ")}`;
    smallest[1] = [...smallest[1], ...small];
  }
  const out = big.map(([k, cs]) => line(k, cs));
  if (small.length >= SLICE_MIN) out.push(line(smallNames.join(" + "), small));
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
