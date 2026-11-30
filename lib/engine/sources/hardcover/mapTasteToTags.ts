// Taste description -> Hardcover tag IDs — spec.md Section 5b. Hardcover is a fixed
// pre-fetch (decided 2026-08-19, no adaptive retry), so this has to pick well in one
// shot: an LLM call, not a keyword/count heuristic.
//
// Design constraint (2026-08-20): `taggable_counts.count` is not a uniform
// trustworthiness signal. Forced-choice-widget tags are already excluded by
// tagExclusions.ts, but a second failure mode survives that filter — broad organic
// mood tags ("dark", "mysterious") carry inflated counts simply because widely-read
// books accumulate more tagging activity overall, not because they're a better fit.
// A naive "pick the highest-count matching tags" selector would systematically prefer
// those broad tags over more specific ones, collapsing different taste inputs onto the
// same 2-3 tags. Fixed structurally, not just by instruction: the candidate list handed
// to the model carries tag names only (no counts, shuffled order) — count literally
// isn't visible input to the selection, so it can't be leaned on even by accident.
import { HARDCOVER_TAG_VOCABULARY } from "./tagVocabulary";
import { noopTrace, type RequestTrace } from "@/lib/trace/requestTrace";
import { callModel, modelFor } from "@/lib/ai/gateway";

const MIN_TAGS = 2;
const MAX_TAGS = 4;

export interface MapTasteToTagsResult {
  tagIds: number[];
  tagNames: string[];
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function buildPrompt(tasteDescription: string, candidateNames: string[]): string {
  return `A reader described the kind of book they want like this:

"${tasteDescription}"

Here is a list of tags from a book-tagging platform. Pick ${MIN_TAGS}-${MAX_TAGS} tags from this exact list that best represent this reader's taste:

${candidateNames.map((name) => `- ${name}`).join("\n")}

Many of these tags are broad, generic descriptors ("dark", "mysterious", "fiction") that could technically apply to a huge range of books. Others are much more specific to a particular texture, theme, or trope. When a more specific tag on the list genuinely fits the reader's description, prefer it over a broader one that only loosely applies — the goal is tags that distinguish this taste input from a different one, not tags that are safe to apply to almost anything. Don't force a fit: if nothing on the list is a good match for some aspect of the description, it's fine to leave that aspect unrepresented rather than reaching for a loosely-related tag.

Respond with ONLY a JSON array of the tag strings you picked, copied exactly as they appear in the list above — no prose before or after it.`;
}

// Scan forward from a `[`, tracking bracket depth, to find the `]` that actually
// closes it — rather than just grabbing the last `]` in the whole string (the old
// /\[[\s\S]*\]/ bug: greedy, so leading prose containing its own bracket, e.g.
// "themes like [betrayal, memory]", got captured from that stray `[` through the
// real array's closing `]` as one invalid blob).
//
// A balanced pair isn't automatically the *right* pair, though: stray bracket text
// before the real array (e.g. "Themes like [x] suggest: [...]") is itself a
// self-contained balanced span, so scanning only the first `[` would isolate `[x]`
// — balanced, but not valid JSON. So this tries each `[` in turn, taking its
// balanced span as a candidate and requiring it to actually JSON.parse as an array;
// on failure it resumes scanning from the next `[` rather than stopping.
function extractJsonArraySpan(responseText: string): string {
  let searchFrom = 0;
  while (true) {
    const start = responseText.indexOf("[", searchFrom);
    if (start === -1) break;

    let depth = 0;
    for (let i = start; i < responseText.length; i++) {
      const ch = responseText[i];
      if (ch === "[") depth++;
      else if (ch === "]") {
        depth--;
        if (depth === 0) {
          const candidate = responseText.slice(start, i + 1);
          try {
            const parsed = JSON.parse(candidate);
            if (Array.isArray(parsed)) return candidate;
          } catch {
            // Balanced but not valid JSON (e.g. "[x]") — keep scanning from the next `[`.
          }
          break;
        }
      }
    }
    searchFrom = start + 1;
  }
  throw new Error(`No JSON array found in response: ${responseText}`);
}

// Manual checks (no test suite exists in this project yet):
//   extractJsonArraySpan('["dark", "atmospheric"]')
//     -> '["dark", "atmospheric"]'
//   extractJsonArraySpan('Themes like [x] suggest: ["dark", "atmospheric"]')
//     -> '["dark", "atmospheric"]'   (old regex grabbed '[x] suggest: ["dark", "atmospheric"]' and threw)
//   extractJsonArraySpan('["dark", "atmospheric"] — these felt like the strongest fit.')
//     -> '["dark", "atmospheric"]'

function parseSelectedTags(responseText: string): string[] {
  // The "no prose before or after" instruction isn't always followed — seen in
  // practice with leading reasoning text ahead of the array (2026-08-20, Step 4
  // real-merge run). Extract the first balanced [...] span rather than assuming the
  // whole trimmed response is valid JSON, same tolerance recommend.ts already applies to
  // the main recommendation response (strips code fences there; this goes one step
  // further since a bare fence strip isn't enough for leading prose).
  const span = extractJsonArraySpan(responseText);
  const parsed = JSON.parse(span);
  if (!Array.isArray(parsed)) throw new Error("Expected a JSON array of tag strings");
  return parsed.filter((t): t is string => typeof t === "string");
}

// The engine stops waiting for the whole Hardcover pre-fetch after 5s (HARDCOVER_DEADLINE_MS in
// lib/engine/recommend.ts), so a slower tag call can't help; this limit makes it stop too,
// instead of running on unobserved. Goes when the book index replaces this call (6.21, 6.27).
const TAG_MAPPING_TIMEOUT_MS = 5_000;

export async function mapTasteToHardcoverTags(
  tasteDescription: string,
  trace: RequestTrace = noopTrace,
): Promise<MapTasteToTagsResult> {
  // Shuffled every call: no positional bias toward whatever happened to be listed first.
  const shuffledVocabulary = shuffle([...HARDCOVER_TAG_VOCABULARY]);
  const prompt = buildPrompt(tasteDescription, shuffledVocabulary.map((t) => t.tag));

  const requestBody = {
    model: modelFor("tagMapping"),
    max_tokens: 300,
    messages: [{ role: "user", content: prompt }],
  };
  const callStart = performance.now();
  const res = await callModel(requestBody, { timeoutMs: TAG_MAPPING_TIMEOUT_MS });
  const data = res.data;
  // Recorded before parsing, so a call whose answer can't be parsed still shows its cost.
  trace.modelCall("A", {
    model: requestBody.model,
    request: requestBody,
    response: data,
    httpStatus: res.status,
    ms: Math.round(performance.now() - callStart),
  });
  if (!res.ok) throw new Error(`Anthropic API error: ${JSON.stringify(data)}`);

  const textBlock = data.content?.find((block: { type: string }) => block.type === "text");
  const selected = parseSelectedTags(textBlock?.text ?? "[]");

  // Guard against hallucinated tag names: only accept exact matches against the
  // real vocabulary, so a malformed model response can't smuggle an invalid tag
  // through to the Hardcover query downstream.
  const byName = new Map(HARDCOVER_TAG_VOCABULARY.map((t) => [t.tag, t]));
  const matched = selected
    .map((name) => byName.get(name))
    .filter((t): t is (typeof HARDCOVER_TAG_VOCABULARY)[number] => t !== undefined);

  trace.add("A", {
    kind: "result",
    selectedByModel: selected,
    matched: matched.map((t) => ({ id: t.id, tag: t.tag })),
    droppedNotInVocabulary: selected.filter((name) => !byName.has(name)),
  });

  return {
    tagIds: matched.map((t) => t.id),
    tagNames: matched.map((t) => t.tag),
  };
}
