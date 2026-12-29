// The hosted database's logins and settings (lib/books/logins.ts). The real connection itself is
// checked by scripts/books-setup.mts, which runs against the real host.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isAddressFor, isWrongPassword, loginAddress, newPassword, setLogin, tooMuch, withSettings } from "@/lib/books/logins";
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
  await db.exec("revoke books_writer from books_app; revoke update (title) on catalog.works from books_app; grant insert on public.schema_migrations to books_app");
  assert.deepEqual(await as("books_app", "reader"), ["change public.schema_migrations"]);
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

test("a saved login is only replaced for a wrong password or a different database", () => {
  const saved = loginAddress(owner, "reader", "p1");
  assert.ok(isAddressFor(saved, owner.replace(".tech/", ".tech:5432/"), "reader"));
  assert.ok(!isAddressFor(saved, owner.replace("quiet", "other"), "reader"));
  assert.ok(!isAddressFor(saved, owner, "writer"));
  assert.ok(!isAddressFor("not an address", owner, "reader"));
  assert.ok(isWrongPassword({ code: "28P01", message: "password authentication failed" }));
  assert.ok(isWrongPassword({ code: "XX000", message: "password authentication failed for user 'books_app'" }));
  for (const passing of [{ code: "XX000", message: "the host is waking up" }, { code: "53300", message: "too many connections" }, new Error("timeout")]) assert.ok(!isWrongPassword(passing));
});

test("saving a setting changes only its own line", () => {
  const before = "A=1\n# BOOKS_READER_URL=old note\nBOOKS_READER_URL=\nB=$2";
  assert.equal(withSettings(before, { BOOKS_READER_URL: "x$&y", BOOKS_WRITER_URL: "w" }), "A=1\n# BOOKS_READER_URL=old note\nBOOKS_READER_URL=x$&y\nB=$2\nBOOKS_WRITER_URL=w\n");
  assert.equal(withSettings("", { A: "1" }), "A=1\n");
  // Listed twice, the last one counts: it's set, and the other goes.
  assert.equal(withSettings("A=1\r\nB=2\r\nexport A = 3\r\nC=4", { A: "9" }), "B=2\r\nA=9\r\nC=4");
});

test("passwords are long, different each time, and safe to put in an address", () => {
  const [a, b] = [newPassword(), newPassword()];
  assert.notEqual(a, b);
  assert.match(a, /^[\w-]{40,}$/);
  assert.equal(encodeURIComponent(a), a);
});

test("a host that hangs up partway through a transaction is an error to handle, not a crash", async () => {
  const { createServer } = await import("node:net");
  // Just enough of a Postgres server: lets anyone in, answers "begin", then hangs up.
  const message = (type: string, body: Buffer) => { const head = Buffer.alloc(5); head.write(type); head.writeInt32BE(body.length + 4, 1); return Buffer.concat([head, body]); };
  const ready = message("Z", Buffer.from("I"));
  const server = createServer((s) => {
    s.on("error", () => {});
    s.once("data", () => {
      s.write(Buffer.concat([message("R", Buffer.alloc(4)), ready]));
      s.once("data", () => { s.write(Buffer.concat([message("C", Buffer.from("BEGIN\0")), ready])); setTimeout(() => s.destroy(), 20); });
    });
  }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const { db, close } = openBooks(`postgresql://a:b@127.0.0.1:${(server.address() as { port: number }).port}/x`);
  try {
    await assert.rejects(db.transaction(async (tx) => {
      await new Promise((r) => setTimeout(r, 100));
      await tx.query("select 1");
    }));
  } finally {
    await close();
    server.close();
  }
});

test("a connection that can't be encrypted is refused, whatever the address says", async () => {
  // A plain server that answers "no encryption here", reached by a name that isn't this machine's own.
  const { createServer } = await import("node:net");
  const server = createServer((s) => s.once("data", () => s.end("N"))).listen(0, "0.0.0.0");
  await new Promise((r) => server.once("listening", r));
  const { port } = server.address() as { port: number };
  try {
    for (const trick of ["sslmode=disable", "ssl=0", "ssl=no-verify"]) {
      const { db, close } = openBooks(`postgresql://a:b@127.0.0.2:${port}/x?${trick}`);
      await assert.rejects(db.query("select 1"), /does not support SSL/, trick);
      await close();
    }
  } finally {
    server.close();
  }
});
