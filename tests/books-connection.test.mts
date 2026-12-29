// The hosted database's logins and settings (lib/books/logins.ts). The real connection itself is
// checked by scripts/books-setup.mts, which runs against the real host.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loginAddress, newPassword, setLogin, tooMuch, withSettings } from "@/lib/books/logins";
import { openBooks } from "@/lib/books/postgres";
import { booksDb } from "./support/db";

const owner = "postgresql://neondb_owner:secret@ep-quiet-1.us-east-1.aws.neon.tech/neondb?sslmode=require";

test("each login does its own job and no more, and the check notices when one can do too much", async () => {
  const db = await booksDb();
  for (const login of ["reader", "writer"] as const) await setLogin(db, login, newPassword());
  await setLogin(db, "reader", newPassword()); // a second run gives a new password, not an error
  const as = async (name: string, login: "reader" | "writer") => {
    await db.exec(`set role ${name}`);
    try { return await tooMuch(db, login); } finally { await db.exec("reset role"); }
  };
  assert.deepEqual(await as("books_app", "reader"), []);
  assert.deepEqual(await as("books_pipeline", "writer"), []);

  await db.exec("grant update (title) on catalog.works to books_app; grant delete on catalog.book_ids to books_pipeline; grant books_writer to books_app");
  const reader = await as("books_app", "reader");
  for (const p of ["change works.title", "add to editions", "act as books_writer"]) assert.ok(reader.includes(p), p);
  assert.deepEqual(await as("books_pipeline", "writer"), ["delete from book_ids"]);
  await db.exec("alter role books_pipeline createrole");
  assert.ok((await as("books_pipeline", "writer")).includes("use administrator powers"));
  // Every attempt was undone.
  assert.equal((await db.query("select from pg_roles where rolname = 'not_allowed'")).length, 0);
});

test("the app's address goes through the pooler, the pipeline's doesn't, and neither holds the owner's password", () => {
  const [reader, writer] = [new URL(loginAddress(owner, "reader", "p1")), new URL(loginAddress(owner, "writer", "p2"))];
  assert.equal(reader.hostname, "ep-quiet-1-pooler.us-east-1.aws.neon.tech");
  assert.equal(writer.hostname, "ep-quiet-1.us-east-1.aws.neon.tech");
  assert.deepEqual([reader.username, reader.password, writer.username, writer.password], ["books_app", "p1", "books_pipeline", "p2"]);
});

test("saving a setting changes only its own line", () => {
  const before = "A=1\n# BOOKS_READER_URL=old note\nBOOKS_READER_URL=\nB=$2";
  assert.equal(withSettings(before, { BOOKS_READER_URL: "x$&y", BOOKS_WRITER_URL: "w" }), "A=1\n# BOOKS_READER_URL=old note\nBOOKS_READER_URL=x$&y\nB=$2\nBOOKS_WRITER_URL=w\n");
  assert.equal(withSettings("", { A: "1" }), "A=1\n");
});

test("passwords are long, different each time, and safe to put in an address", () => {
  const [a, b] = [newPassword(), newPassword()];
  assert.notEqual(a, b);
  assert.match(a, /^[\w-]{40,}$/);
  assert.equal(encodeURIComponent(a), a);
});

test("a connection that can't be encrypted is refused, whatever the address says", async () => {
  // A plain server that answers "no encryption here", reached by a name that isn't this machine's own.
  const { createServer } = await import("node:net");
  const server = createServer((s) => s.once("data", () => s.end("N"))).listen(0, "0.0.0.0");
  await new Promise((r) => server.once("listening", r));
  const { port } = server.address() as { port: number };
  const { db, close } = openBooks(`postgresql://a:b@127.0.0.2:${port}/x?sslmode=disable`);
  try {
    await assert.rejects(db.query("select 1"), /does not support SSL/);
  } finally {
    await close();
    server.close();
  }
});
