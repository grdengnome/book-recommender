// Sets up the hosted book database, or checks one that's already set up. Safe to run again.
//   node --no-warnings --env-file=.env.local --import ./tests/support/resolve.mts scripts/books-setup.mts
// Needs BOOKS_OWNER_URL in .env.local (the direct address, connection pooling off). It applies any new
// migrations, makes the app's and the pipeline's logins and writes their addresses into .env.local,
// then proves what each login can and can't do. It never prints an address or a password.
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type { BookInput } from "@/lib/contracts/books";
import type { Db } from "@/lib/books/db";
import { giveRole, LOGINS, loginAddress, newPassword, setLogin, tooMuch, withSettings, type Login } from "@/lib/books/logins";
import { migrate } from "@/lib/books/migrate";
import { openBooks } from "@/lib/books/postgres";
import { bookPipelineStore, bookStore } from "@/lib/books/store";

const FILE = ".env.local";
const median = (n: number[]) => Math.round([...n].sort((a, b) => a - b)[Math.floor(n.length / 2)]);
const time = async (work: () => Promise<unknown>) => { const t = performance.now(); await work(); return performance.now() - t; };

// Opens a connection for one job and always closes it.
async function using<T>(address: string, work: (db: Db) => Promise<T>): Promise<T> {
  const { db, close } = openBooks(address);
  try { return await work(db); } finally { await close(); }
}

// Written beside the real file, then swapped in whole, so a failure partway can't lose other settings.
function saveSetting(name: string, value: string): void {
  const draft = `${FILE}.new.local`;
  try {
    writeFileSync(draft, withSettings(readFileSync(FILE, "utf8"), { [name]: value }), { mode: 0o600 });
    renameSync(draft, FILE);
  } finally {
    rmSync(draft, { force: true });
  }
}

// A login already saved in .env.local is kept if it still gets in to this same database. Only a clear
// "wrong password" gets it a new one: that would lock out every other copy, so a passing fault stops here.
async function works(address: string | undefined, login: Login, owner: string): Promise<boolean> {
  if (!address) return false;
  try {
    if (!URL.canParse(address)) return false;
    const [a, b] = [new URL(address), new URL(loginAddress(owner, login, "x"))];
    if (a.host !== b.host || a.pathname !== b.pathname || a.username !== b.username) return false;
    await using(address, (db) => db.query("select 1"));
    return true;
  } catch (err) {
    if ((err as { code?: string }).code === "28P01") return false;
    throw err;
  }
}

async function main() {
  const owner = process.env.BOOKS_OWNER_URL;
  if (!owner) throw new Error(`BOOKS_OWNER_URL is missing: is it in ${FILE}, and saved?`);
  let host: string;
  try { host = new URL(owner).hostname; } catch { throw new Error("BOOKS_OWNER_URL isn't a full address. It starts with postgresql:// and has no quotes or spaces around it."); }
  if (host.split(".")[0].endsWith("-pooler")) throw new Error("BOOKS_OWNER_URL is the pooled address. In Neon's Connect window, turn connection pooling off and copy it again.");

  const address = {} as Record<Login, string>;
  await using(owner, async (db) => {
    const first = await time(() => db.query("select 1"));
    const [{ v }] = await db.query<{ v: string }>("select current_setting('server_version') as v");
    console.log(`Connected (Postgres ${v}, ${Math.round(first)} ms to open the door).`);
    const applied = await migrate(db);
    console.log(applied.length ? `Structure: applied ${applied.join(", ")}.` : "Structure: already up to date.");
    for (const login of Object.keys(LOGINS) as Login[]) {
      const { name, setting } = LOGINS[login];
      const saved = process.env[setting];
      if (await works(saved, login, owner)) {
        await giveRole(db, login);
        address[login] = saved!;
        console.log(`Login ${name}: already set up.`);
        continue;
      }
      const password = newPassword();
      await setLogin(db, login, password);
      address[login] = loginAddress(owner, login, password);
      saveSetting(setting, address[login]);
      console.log(`Login ${name}: made, and saved in ${FILE} as ${setting}.`);
    }
  });

  let ok = true;
  const report = (what: string, problems: string[]) => {
    console.log(`${problems.length ? "FAIL" : "ok  "}  ${what}${problems.length ? `: it can ${problems.slice(0, 8).join(", ")}${problems.length > 8 ? ` and ${problems.length - 8} more` : ""}` : ""}`);
    if (problems.length) ok = false;
  };
  console.log("\nChecks on the real database (every attempt is undone):");
  await using(address.reader, async (db) => {
    report("the app's login can read books and change nothing", await tooMuch(db, "reader"));
    const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from catalog.works");
    console.log(`ok    the app's login can read (${n} books stored)`);
  });
  await using(address.writer, async (db) => {
    report("the pipeline's login can't delete IDs, bring back hidden covers or change the structure", await tooMuch(db, "writer"));
    // Saves a made-up book and reads it back, inside one transaction that's then undone.
    const undo = new Error("undo");
    let same = false;
    await db.transaction(async (tx) => {
      const inside: Db = { ...tx, transaction: (work) => work(tx) };
      const book: BookInput = { externalIds: [{ source: "openlibrary", id: "setup-check" }], status: "thin", title: { value: "Setup check: naïve café 📚", source: "openlibrary" }, authors: [{ name: "Nobody", source: "openlibrary" }], labels: [], editions: [{ externalId: { source: "openlibrary", id: "setup-check" }, pages: 123 }] };
      const saved = await bookPipelineStore(inside).saveBook(book);
      const [back] = "id" in saved ? await bookStore(inside).byIds([saved.id]) : [];
      same = back?.title === book.title.value && back.pages === 123;
      throw undo;
    }).catch((err) => { if (err !== undo) throw err; });
    console.log(`${same ? "ok  " : "FAIL"}  a book can be saved and read back unchanged`);
    ok &&= same;
  });
  await using(address.reader, async (db) => {
    const open = await time(() => db.query("select 1"));
    const reads: number[] = [];
    for (let i = 0; i < 20; i++) reads.push(await time(() => bookStore(db).byIds(["00000000-0000-4000-8000-000000000000"])));
    console.log(`\nSpeed from this machine, not from the app's host: ${Math.round(open)} ms to connect, ${median(reads)} ms a question (middle of 20).`);
  });
  console.log(ok ? "\nAll good." : "\nSomething isn't right. Don't use this database yet: send Claude the lines above.");
  if (!ok) process.exitCode = 1;
}

main().catch((err: unknown) => {
  // Only the message and code, never the whole error: it can carry connection details.
  const { message, code } = err as { message?: string; code?: string };
  console.error(`Stopped: ${(message || "no reason given").replace(/postgres(ql)?:\/\/\S+/g, "(address hidden)")}${code ? ` (${code})` : ""}`);
  process.exitCode = 1;
});
