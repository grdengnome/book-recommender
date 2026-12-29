// Applies the numbered files in migrations/, once each and in order. A change to the database is
// always a new file in a pull request; an applied file is never edited, and this refuses if one was.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Db } from "./db";

export interface Migration {
  name: string;
  sql: string;
}

export function readMigrations(dir = path.join(process.cwd(), "lib/books/migrations")): Migration[] {
  return readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((name) => ({ name, sql: readFileSync(path.join(dir, name), "utf8") }));
}

const fingerprint = (sql: string) => createHash("sha256").update(sql.replace(/\r\n/g, "\n")).digest("hex");

export async function migrate(db: Db, migrations = readMigrations()): Promise<string[]> {
  await db.exec("create table if not exists public.schema_migrations (name text primary key, fingerprint text not null, applied_at timestamptz not null default now())");
  const done = new Map((await db.query<{ name: string; fingerprint: string }>("select name, fingerprint from public.schema_migrations")).map((r) => [r.name, r.fingerprint]));
  const missing = [...done.keys()].filter((name) => !migrations.some((m) => m.name === name));
  if (missing.length) throw new Error(`The database has changes this code doesn't know: ${missing.join(", ")}. Update the code first.`);
  const edited = migrations.filter((m) => done.has(m.name) && done.get(m.name) !== fingerprint(m.sql));
  if (edited.length) throw new Error(`Already applied, then edited: ${edited.map((m) => m.name).join(", ")}. Put the change in a new file instead.`);
  const last = [...done.keys()].sort().pop() ?? "";
  const todo = migrations.filter((m) => !done.has(m.name));
  const late = todo.filter((m) => m.name < last);
  if (late.length) throw new Error(`Numbered before ones already applied: ${late.map((m) => m.name).join(", ")}. Give it the next number.`);
  for (const m of todo) {
    await db.transaction(async (tx) => {
      await tx.exec(m.sql);
      await tx.query("insert into public.schema_migrations (name, fingerprint) values ($1, $2)", [m.name, fingerprint(m.sql)]);
    });
  }
  return todo.map((m) => m.name);
}
