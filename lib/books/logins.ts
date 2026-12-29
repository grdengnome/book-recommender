// The two logins and what each may do. The roles (what's allowed) are in migrations/0002-logins.sql;
// a login is a name and password that's given one role. Made with SQL on purpose: a login made in
// Neon's website can read and write everything.
import { randomBytes } from "node:crypto";
import type { Db } from "./db";

export const LOGINS = {
  reader: { name: "books_app", role: "books_reader", setting: "BOOKS_READER_URL" },
  writer: { name: "books_pipeline", role: "books_writer", setting: "BOOKS_WRITER_URL" },
} as const;
export type Login = keyof typeof LOGINS;

// Letters, digits, - and _ only, so it's safe in SQL and in a web address. The ending guarantees the
// mix of characters hosts ask for.
export const newPassword = () => `${randomBytes(30).toString("base64url")}-aA1`;

export async function setLogin(db: Db, login: Login, password: string): Promise<void> {
  const { name, role } = LOGINS[login];
  if (!/^[\w-]{20,}$/.test(password)) throw new Error("The password has characters that aren't safe here");
  const exists = (await db.query("select from pg_roles where rolname = $1", [name])).length > 0;
  await db.exec(`${exists ? "alter" : "create"} role ${name} login password '${password}'; grant ${role} to ${name};`);
}

// The app opens many short connections, so its address goes through Neon's pooler.
export function loginAddress(owner: string, login: Login, password: string): string {
  const url = new URL(owner);
  url.username = LOGINS[login].name;
  url.password = password;
  if (login === "reader" && url.hostname.endsWith(".neon.tech")) url.hostname = url.hostname.replace(/^([^.]+)/, "$1-pooler");
  return url.href;
}

// Sets lines in a settings file, leaving every other line exactly as it was.
export function withSettings(text: string, values: Record<string, string>): string {
  let out = text;
  for (const [name, value] of Object.entries(values)) {
    const line = new RegExp(`^${name}=.*$`, "m");
    out = line.test(out) ? out.replace(line, () => `${name}=${value}`) : `${out}${out && !out.endsWith("\n") ? "\n" : ""}${name}=${value}\n`;
  }
  return out;
}

const UNDO = new Error("undo");
const REFUSED = "42501"; // Postgres's code for "permission denied"

// Really tries it, then undoes it. Anything but a clear "permission denied" counts as let through.
async function letThrough(db: Db, sql: string): Promise<boolean> {
  try {
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      throw UNDO;
    });
  } catch (err) {
    return (err as { code?: string }).code !== REFUSED;
  }
  return true;
}

// What this connection can do that its login shouldn't be able to. Empty means it's as it should be.
export async function tooMuch(db: Db, login: Login): Promise<string[]> {
  const problems: string[] = [];
  const attempt = async (what: string, sql: string) => {
    if (await letThrough(db, sql)) problems.push(what);
  };
  const tables = (await db.query<{ name: string }>("select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'catalog' and c.relkind = 'r' order by 1")).map((t) => t.name);
  if (!tables.length) throw new Error("The book tables aren't there, or this login can't see them");

  for (const t of login === "reader" ? tables : ["book_ids", "hidden_covers"]) {
    if (login === "reader") await attempt(`add to ${t}`, `insert into catalog.${t} default values`);
    await attempt(`delete from ${t}`, `delete from catalog.${t} where false`);
    const columns = await db.query<{ name: string }>("select attname as name from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped and has_column_privilege(attrelid, attnum, 'UPDATE')", [`catalog.${t}`]);
    for (const c of columns) if (!(login === "writer" && t === "book_ids" && c.name === "merged_into")) problems.push(`change ${t}.${c.name}`);
  }
  for (const t of tables) await attempt(`empty ${t}`, `truncate catalog.${t} cascade`);
  for (const where of ["catalog", "public"]) await attempt(`make a table in ${where}`, `create table ${where}.not_allowed (id int)`);
  await attempt("make a login", "create role not_allowed");
  const roles = await db.query<{ name: string }>("select rolname as name from pg_roles where rolname <> current_user and pg_has_role(current_user, oid, 'member') and rolname <> $1", [LOGINS[login].role]);
  for (const r of roles) problems.push(`act as ${r.name}`);
  const powers = await db.query("select from pg_roles where rolname = current_user and (rolsuper or rolcreatedb or rolcreaterole or rolbypassrls or rolreplication)");
  if (powers.length) problems.push("use administrator powers");
  return problems;
}
