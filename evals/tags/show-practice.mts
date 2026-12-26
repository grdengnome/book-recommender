// Prints what each run said about the practice books, side by side (free), for tuning the
// instructions. Practice books only: a run on the review or sealed books is refused, so this can
// never show the owner whose word is whose.
//   RUNS=practice,practice-2 node --no-warnings --import ./tests/support/resolve.mts evals/tags/show-practice.mts
import { loadRun, loadSample } from "./files";

const runs = (process.env.RUNS ?? "practice,practice-2").split(",").map((n) => loadRun(n.trim()));
for (const r of runs) if (r.which !== "practice") throw new Error(`Run "${r.name}" isn't on the practice books, so its words stay hidden until the blind review is done`);
const titles = new Map(loadSample().filter((b) => b.split === "practice").map((b) => [String(b.id), b.title]));
for (const { id } of runs[0].books) {
  console.log(`\n## ${titles.get(id) ?? id}`);
  for (const r of runs) {
    const b = r.books.find((x) => x.id === id);
    const t = b?.tags;
    console.log(t ? `${r.name}: ${t.moods.map((m) => `${m.tag} (${m.strength})`).join(", ") || "no moods"}\n  No word for: ${t.noTagFits.join("; ") || "nothing"}\n  ${t.summary}${t.summaryProblem ? `\n  SUMMARY PROBLEM: ${t.summaryProblem}` : ""}` : `${r.name}: ${b?.error ?? "not in this run"}`);
  }
}
