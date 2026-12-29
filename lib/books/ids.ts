// Our own IDs. They're worked out from the first outside ID a book is saved with, so rebuilding the
// index from its source files gives every book the same ID again, and readers' history (which will
// point at these IDs) never breaks. A book keeps its ID when it gains other outside IDs later.
import { createHash } from "node:crypto";
import type { ExternalId } from "@/lib/contracts/books";
import { mainTitle, norm } from "@/lib/engine/sources/bookMatch";

// Fixed forever: changing it would change every ID.
const NAMESPACE = Buffer.from("6f1d7a52c0c94e0f9b3e5a8d2c417b60", "hex");

// A standard name-based UUID (version 5).
function uuid(name: string): string {
  const h = createHash("sha1").update(NAMESPACE).update(name).digest().subarray(0, 16);
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export const bookId = (e: ExternalId) => uuid(`book:${e.source}:${e.id}`);
export const editionId = (e: ExternalId) => uuid(`edition:${e.source}:${e.id}`);
// Without a catalog ID, authors with the same name count as one person until a source tells them apart.
export const authorId = (a: { name: string; source: string; externalId?: string }) => uuid(a.externalId ? `author:${a.source}:${a.externalId}` : `author:name:${norm(a.name)}`);

// Main title and author surname, ignoring subtitles, accents and capitals (bookMatch.ts).
export const matchKey = (title: string, author: string) => `${norm(mainTitle(title)) || norm(title)}|${norm(author).split(" ").pop() ?? ""}`;
