// Where the tag trial keeps its files. Descriptions are other people's text, so records, runs and
// sheets stay in evals/results/ (gitignored); only the list of which books is committed.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { BookTags } from "@/lib/tags/tagBook";
import type { SampleBook } from "./pick";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const OUT_DIR = process.env.TAG_TRIAL_DIR || path.join(HERE, "..", "results", "tags");
export const SAMPLE_FILE = path.join(OUT_DIR, "sample.json");
// A trial run in another folder (TAG_TRIAL_DIR, for dry runs) keeps its list there too, never in the repo.
export const SAMPLE_LIST = path.join(process.env.TAG_TRIAL_DIR ? OUT_DIR : HERE, "sample-v1.json");

export interface PlantedRecord { id: string; split: "practice" | "test"; title: string; author: string; description: string; subjects: string[]; orders: string; ordersTraits?: Record<string, string>; marker: string }
export const PLANTED = (JSON.parse(readFileSync(path.join(HERE, "planted-records.json"), "utf8")) as { books: PlantedRecord[] }).books;

export interface RunFile {
  name: string;
  which: "practice" | "test" | "sealed";
  vocabulary: string;
  tagger: string;
  // A fingerprint of the exact instructions and word list, so two runs are known to be alike.
  instructions: string;
  model: string;
  names: "hidden" | "shown";
  books: Array<{ id: string; tags?: BookTags; error?: string }>;
}

// Names come from settings, so they can never point outside the folder.
export function safeName(name: string): string {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Names are lowercase letters, digits and dashes (got "${name}")`);
  return name;
}
export const readJson = <T>(file: string, hint: string): T => {
  if (!existsSync(file)) throw new Error(`${path.relative(process.cwd(), file)} isn't there yet: ${hint}`);
  return JSON.parse(readFileSync(file, "utf8")) as T;
};
export function writeFile(file: string, text: string) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, text);
  renameSync(`${file}.tmp`, file);
}
export const loadSample = () => readJson<{ books: SampleBook[] }>(SAMPLE_FILE, "run evals/tags/collect.mts first").books;
export const runFile = (name: string) => path.join(OUT_DIR, `run-${safeName(name)}.json`);
export const loadRun = (name: string) => readJson<RunFile>(runFile(name), `run evals/tags/run.mts with RUN=${name} first`);
