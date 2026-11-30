// Hardcover candidate pool prep — spec.md Section 5b (Hardcover supplements Open
// Library's pool; it does not filter or re-rank OL's results, per the merge decision
// logged 2026-08-15 / memory project-hardcover-taste-signal-investigation).
//
// Ranking strategy: tag-match relevance, not `users_count desc`. The 2026-08-16
// ordering investigation (experiments/hardcover-order-candidates-raw.json) tested
// users_count desc, rating desc, release_date desc, no-sort+shuffle, and tag-match
// relevance against the same 2 eval inputs — users_count desc reproduced the exact
// platform-wide popularity convergence (1984, Harry Potter, Animal Farm...) that
// this project has been fighting since July; rating desc and release_date desc each
// surfaced their own noise (near-1-user 5.0 ratings; near-all-2026 releases).
// Tag-match relevance — sum of `taggable_counts.count` (how many users applied THAT
// specific tag to THAT book) across the queried tag IDs — was the one that tracked
// the actual query rather than platform-wide or single-axis noise. Decided, not
// re-litigated here.
//
import { noopTrace, type RequestTrace } from "@/lib/trace/requestTrace";

const HARDCOVER_ENDPOINT = "https://api.hardcover.app/v1/graphql";
const RAW_FETCH_LIMIT = 100; // taggable_counts rows pulled before summing/dedup — matches the depth used in the ordering test

// PROVISIONAL — widened from 15 (2026-08-20) after experiments/hardcover-diag-ranks16-30.mjs
// confirmed ranks 16-30 are junk-free at the same depth RAW_FETCH_LIMIT already pulls.
// Ranks 16-30 carry the same mainstream lean as the top 15, so this doesn't improve
// obscurity on its own — it widens the pool available to shuffle within for a given
// tag combination, for session-to-session variety when the same tags get reselected.
const WORKING_POOL_SIZE = 30;

// A hard rank cutoff (old behavior) let low-relevance candidates through once a tag
// combination ran thin on strong matches. experiments/step3b-relevance-distribution.mts
// (2026-08-20, all 4 Step 2 tag sets) showed relevance=1 is where composition breaks:
// candidates matched through a single thinly-applied tag lose genre coherence (case-1's
// `Emotional`-only tail was Grisham/Sanderson/Follett against a literary-classics brief;
// case-8's `reflective`-only tail was much the same). relevance>=2 is where every case's
// own data showed the shift back to on-theme results — not a guessed number.
const RELEVANCE_FLOOR = 2;

interface TaggableCountRow {
  count: number;
  tag: { tag: string } | null;
  book: {
    id: number;
    title: string;
    users_count: number;
    contributions: { author: { name: string } | null }[];
  } | null;
}

interface RankedBook {
  hcBookId: number;
  title: string;
  author: string;
  matchedTags: string[];
  tagCounts: Record<string, number>; // per matched tag, the count summed into tagRelevanceSum (trace only)
  tagRelevanceSum: number;
  usersCount: number;
}

// Same shape as lib/engine/sources/openlibrary/searchBooks.ts's BookCandidate (title, author, subjects) so
// a later merge step can dedupe across sources without a translation layer. usersCount
// is the one piece of ranking metadata kept — reserved for merge-time tiebreaking, not
// exposed to the model as a visible ranking signal (see step 6 of this pipeline).
export interface HardcoverBookCandidate {
  title: string;
  author: string;
  subjects: string[];
  usersCount: number;
  // Internal plumbing for pick tracing, like usersCount never model-facing (recommend.ts
  // strips it via toModelPool). If one title+author appears under several Hardcover
  // book IDs in the raw rows, the first row's ID is the one kept (see rankByTagRelevance).
  hcBookId: number;
}

export interface PreparePoolResult {
  pool: HardcoverBookCandidate[];
  poolSize: number;
}

// Exported for lib/engine/verify/lookupPickMetadata.ts. Every caller passes a timeout signal.
export async function hcGraphql<T>(
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const token = process.env.HARDCOVER_API_TOKEN;
  if (!token) throw new Error("HARDCOVER_API_TOKEN is not set");
  const auth = token.startsWith("Bearer ") ? token : `Bearer ${token}`;

  const res = await fetch(HARDCOVER_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    body: JSON.stringify({ query, variables }),
    signal,
  });

  const bodyText = await res.text();
  let json: { data?: T; errors?: unknown; error?: unknown; message?: unknown };
  try {
    json = JSON.parse(bodyText);
  } catch {
    throw new Error(
      `Hardcover API returned non-JSON response (status ${res.status}): ${bodyText.slice(0, 200)}`
    );
  }

  if (!res.ok) {
    const detail = json?.errors ? JSON.stringify(json.errors) : json?.error || json?.message || bodyText.slice(0, 200);
    throw new Error(`Hardcover API request failed (status ${res.status}): ${detail}`);
  }

  // Standard GraphQL errors array — request reached execution but resolvers failed.
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  // Non-standard top-level error shape — some auth failures short-circuit before
  // reaching GraphQL execution and return { error: "..." } / { message: "..." } instead.
  if (json.error || json.message) throw new Error(String(json.error || json.message));

  return json.data as T;
}

// Step 1: retrieve books via the Hardcover tag query for the queried tags.
// Queries `taggable_counts` directly (root-queryable) rather than `books`, since it
// carries the per-(book, tag) `count` that step 2's ranking needs — `books` has no
// such field itself.
async function fetchTaggableCounts(tagIds: number[], signal: AbortSignal): Promise<TaggableCountRow[]> {
  const query = `
    query BooksByTags($tagIds: [Int!], $limit: Int!) {
      taggable_counts(
        where: { tag_id: { _in: $tagIds }, taggable_type: { _eq: "Book" } }
        order_by: { count: desc }
        limit: $limit
      ) {
        count
        tag { tag }
        book {
          id
          title
          users_count
          contributions(limit: 1) { author { name } }
        }
      }
    }`;
  const data = await hcGraphql<{ taggable_counts: TaggableCountRow[] }>(
    query,
    { tagIds, limit: RAW_FETCH_LIMIT },
    signal,
  );
  return data.taggable_counts;
}

// Step 2: rank by tag-match relevance — sum matched-tag counts per book, descending.
// A book can appear once per matched tag it carries, so this also does the per-book
// dedup within this source (title+author key) before the pool ever reaches a
// cross-source merge.
function rankByTagRelevance(rows: TaggableCountRow[]): RankedBook[] {
  const byBook = new Map<string, RankedBook>();
  let droppedForNoAuthor = 0;

  for (const row of rows) {
    if (!row.book?.title) continue;
    const author = row.book.contributions[0]?.author?.name;
    if (!author) {
      droppedForNoAuthor++;
      continue;
    }
    const tagName = row.tag?.tag;

    const key = `${row.book.title.trim().toLowerCase()}::${author.trim().toLowerCase()}`;
    const existing = byBook.get(key);
    if (existing) {
      existing.tagRelevanceSum += row.count;
      if (tagName && !existing.matchedTags.includes(tagName)) existing.matchedTags.push(tagName);
      if (tagName) existing.tagCounts[tagName] = (existing.tagCounts[tagName] ?? 0) + row.count;
    } else {
      byBook.set(key, {
        hcBookId: row.book.id,
        title: row.book.title,
        author,
        matchedTags: tagName ? [tagName] : [],
        tagCounts: tagName ? { [tagName]: row.count } : {},
        tagRelevanceSum: row.count,
        usersCount: row.book.users_count,
      });
    }
  }

  if (droppedForNoAuthor > 0) {
    console.log(`prepareHardcoverPool: dropped ${droppedForNoAuthor} row(s) with no author`);
  }

  return [...byBook.values()].sort((a, b) => b.tagRelevanceSum - a.tagRelevanceSum);
}

// Step 4: Fisher-Yates shuffle — same algorithm as searchBooks.ts's position-bias
// mitigation. Order varies per call; which books qualified (step 2/3) does not.
function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// `deadline` ends the fetch when the engine stops waiting for Hardcover (one clock for the whole
// pre-fetch, started with the request: HARDCOVER_DEADLINE_MS in lib/engine/recommend.ts), so it
// never runs on unobserved.
export async function prepareHardcoverPool(
  tagIds: number[],
  deadline: AbortSignal,
  trace: RequestTrace = noopTrace,
): Promise<PreparePoolResult> {
  const fetchStart = performance.now();
  const rows = await fetchTaggableCounts(tagIds, deadline); // 1: retrieve
  const fetchMs = Math.round(performance.now() - fetchStart);
  const ranked = rankByTagRelevance(rows); // 2: rank by tag-match relevance
  // 3: fill up to WORKING_POOL_SIZE with candidates clearing RELEVANCE_FLOOR, in ranked
  // order — `ranked` is already sorted descending, so filter-then-slice stops early
  // rather than padding with subthreshold candidates once the floor runs out.
  const truncated = ranked.filter((b) => b.tagRelevanceSum >= RELEVANCE_FLOOR).slice(0, WORKING_POOL_SIZE);
  const shuffled = shuffle(truncated); // 4: shuffle within the truncated pool

  // 5+6: normalize to BookCandidate-compatible shape; strip ranking metadata
  // (tagRelevanceSum, matched-tag list beyond 2, raw ordering) except usersCount,
  // which is kept for merge-time tiebreaking only, not as a visible ranking field.
  const pool: HardcoverBookCandidate[] = shuffled.map((b) => ({
    title: b.title,
    author: b.author,
    subjects: b.matchedTags.slice(0, 2),
    usersCount: b.usersCount,
    hcBookId: b.hcBookId,
  }));

  if (trace.enabled) {
    // The ranking metadata stripped above, kept for the trace only: every ranked book with
    // its score, and why it did or didn't make the pool.
    const kept = new Set(truncated);
    trace.add("B", {
      kind: "result",
      tagIds,
      catalogCall: { endpoint: HARDCOVER_ENDPOINT, rowLimit: RAW_FETCH_LIMIT, ms: fetchMs },
      rawRowCount: rows.length,
      rowsDroppedNoAuthor: rows.filter((r) => r.book?.title && !r.book.contributions[0]?.author?.name).length,
      relevanceFloor: RELEVANCE_FLOOR,
      workingPoolSize: WORKING_POOL_SIZE,
      ranked: ranked.map((b, i) => ({
        rank: i + 1,
        title: b.title,
        author: b.author,
        hcBookId: b.hcBookId,
        tagRelevanceSum: b.tagRelevanceSum,
        tagCounts: b.tagCounts,
        usersCount: b.usersCount,
        outcome: kept.has(b)
          ? "in_pool"
          : b.tagRelevanceSum < RELEVANCE_FLOOR
            ? "below_relevance_floor"
            : "past_working_pool_size",
      })),
      poolSize: pool.length,
      pool, // in the shuffled order merge receives
    });
  }

  return { pool, poolSize: pool.length };
}
