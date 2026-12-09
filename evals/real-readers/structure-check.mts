// The free structure check for the real-reader test (D3b plan, step 2; decision 3.19). It reads the
// downloaded Goodreads interactions file and reports only the data's shape: its fields, how many
// ratings and readers it holds, and how many readers qualify under the plan's rules and each
// fallback step. No model is called, nothing is graded and no reader's books are printed, so no
// result can leak into the plan. Costs nothing.
//
//   node --max-old-space-size=6144 --import ./tests/support/resolve.mts evals/real-readers/structure-check.mts
//   READERS_DATA=~/goodreads node --import ./tests/support/resolve.mts evals/real-readers/structure-check.mts
//
// READERS_DATA is the folder holding the download (default ~/goodreads, outside the repo).
import { createReadStream, existsSync } from "node:fs";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import os from "node:os";
import path from "node:path";
import { RULES, splitReader, toRating, type Rating } from "./qualify";

const dir = (process.env.READERS_DATA || path.join(os.homedir(), "goodreads")).replace(/^~(?=$|\/)/, os.homedir());
const file = path.join(dir, "goodreads_interactions_mystery_thriller_crime.json.gz");
if (!existsSync(file)) {
  console.error(`Not found: ${file}\nDownload it first (see the D3b PR), or set READERS_DATA to its folder.`);
  process.exit(1);
}

const byReader = new Map<string, Rating[]>();
let lines = 0, ratings = 0, badLines = 0;
const stars = [0, 0, 0, 0, 0, 0];
let fields: string[] = [];
const lineReader = createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
for await (const line of lineReader) {
  if (!line.trim()) continue;
  lines++;
  let rec: Record<string, unknown>;
  try {
    rec = JSON.parse(line);
  } catch {
    badLines++;
    continue;
  }
  if (lines === 1) fields = Object.keys(rec);
  const r = toRating(rec as Parameters<typeof toRating>[0]);
  if (!r || typeof rec.user_id !== "string") continue;
  ratings++;
  stars[r.stars]++;
  // Counting needs only stars and dates; dropping the book id keeps 25M lines within memory.
  const slim: Rating = { bookId: "", stars: r.stars, time: r.time };
  const list = byReader.get(rec.user_id);
  if (list) list.push(slim);
  else byReader.set(rec.user_id, [slim]);
  if (lines % 5_000_000 === 0) console.log(`…read ${lines.toLocaleString()} lines`);
}

console.log(`\nFile: ${path.basename(file)}`);
console.log(`Fields: ${fields.join(", ")}`);
const needed = ["user_id", "book_id", "rating", "read_at", "date_added"];
const missing = needed.filter((f) => !fields.includes(f));
console.log(missing.length ? `MISSING FIELDS: ${missing.join(", ")}` : "All needed fields present.");
console.log(`Lines: ${lines.toLocaleString()} (unreadable: ${badLines}) · dated ratings: ${ratings.toLocaleString()} · readers with a rating: ${byReader.size.toLocaleString()}`);
console.log(`Stars: ${[1, 2, 3, 4, 5].map((s) => `${s}★ ${((100 * stars[s]) / Math.max(1, ratings)).toFixed(1)}%`).join(" · ")}`);

console.log(`\nReaders who qualify (the plan needs 60):`);
for (const [name, rules] of Object.entries(RULES)) {
  let n = 0;
  for (const list of byReader.values()) if (splitReader(list, rules)) n++;
  const label = { main: "main rules (3 loved, 3 disliked 1–2★)", fallback1: "fallback 1 (2 loved, 2 disliked 1–2★)", fallback2: "fallback 2 (2 loved, 2 disliked 1–3★)" }[name];
  console.log(`  ${label}: ${n.toLocaleString()}${n >= 60 ? "  ✓ enough" : ""}`);
}
console.log(`\nThe plan uses the first line marked "enough". Open Library lookups happen at sampling time; books not found are dropped and counted.`);
