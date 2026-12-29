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

// Gives an existing login its role again, in case it was lost. Its password stays.
export const giveRole = (db: Db, login: Login) => db.exec(`grant ${LOGINS[login].role} to ${LOGINS[login].name}`);

// The app opens many short connections, so its address goes through Neon's pooler.
export function loginAddress(owner: string, login: Login, password: string): string {
  const url = new URL(owner);
  url.username = LOGINS[login].name;
  url.password = password;
  if (login === "reader" && url.hostname.endsWith(".neon.tech")) url.hostname = url.hostname.replace(/^([^.]+)/, "$1-pooler");
  return url.href;
}

// Is this saved address the one we'd make for this login today, whatever its password?
export function isAddressFor(saved: string, owner: string, login: Login): boolean {
  if (!URL.canParse(saved)) return false;
  const [a, b] = [new URL(saved), new URL(loginAddress(owner, login, "x"))];
  const where = (u: URL) => [u.hostname, u.port || "5432", u.pathname, u.username].join(" ");
  return where(a) === where(b);
}

// A clear "wrong password", and nothing else. Postgres has a code for it; Neon's front door sends a
// general code instead, so there the message has to say so.
export function isWrongPassword(err: unknown): boolean {
  const { code, message = "" } = err as { code?: string; message?: string };
  return code === "28P01" || (code === "XX000" && message.startsWith("password authentication failed for user"));
}

// Sets lines in a settings file, leaving every other line exactly as it was. If a name is there more
// than once the last one is what counts, so that one is set and the earlier ones go.
export function withSettings(text: string, values: Record<string, string>): string {
  let out = text;
  for (const [name, value] of Object.entries(values)) {
    const line = `[ \\t]*(?:export[ \\t]+)?${name}[ \\t]*=.*`;
    const left = (out.match(new RegExp(`^${line}$`, "gm")) ?? []).length;
    for (let i = 1; i < left; i++) out = out.replace(new RegExp(`^${line}(\\r?\\n)`, "m"), "");
    out = left ? out.replace(new RegExp(`^${line}$`, "m"), () => `${name}=${value}`) : `${out}${out && !out.endsWith("\n") ? "\n" : ""}${name}=${value}\n`;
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
  // Anywhere else in the database: no writing, and no new schemas.
  const elsewhere = await db.query<{ name: string }>(`select n.nspname || '.' || c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p') and n.nspname <> 'catalog' and n.nspname !~ '^(pg_|information_schema$)'
      and (has_any_column_privilege(c.oid, 'INSERT, UPDATE') or has_table_privilege(c.oid, 'DELETE, TRUNCATE')) order by 1`);
  for (const t of elsewhere) problems.push(`change ${t.name}`);
  if ((await db.query<{ yes: boolean }>("select has_database_privilege(current_database(), 'CREATE') as yes"))[0].yes) problems.push("make a schema");
  const roles = await db.query<{ name: string }>("select rolname as name from pg_roles where rolname <> current_user and pg_has_role(current_user, oid, 'member') and rolname <> $1", [LOGINS[login].role]);
  for (const r of roles) problems.push(`act as ${r.name}`);
  const powers = await db.query("select from pg_roles where rolname = current_user and (rolsuper or rolcreatedb or rolcreaterole or rolbypassrls or rolreplication)");
  if (powers.length) problems.push("use administrator powers");
  return problems;
}
