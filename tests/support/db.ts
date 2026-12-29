// A real Postgres in memory, for tests: no server, no keys, nothing kept. It stands in for the hosted
// database behind the same Db shape, so the tests run the SQL that will really run.
import { PGlite, type Transaction } from "@electric-sql/pglite";
import type { Db } from "@/lib/books/db";
import { migrate } from "@/lib/books/migrate";

function wrap(on: PGlite | Transaction): Db {
  return {
    query: async <T,>(sql: string, params?: unknown[]) => (await on.query<T>(sql, params)).rows,
    exec: async (sql) => void (await on.exec(sql)),
    // Postgres has no transaction inside a transaction, and the code never needs one.
    transaction: async (work) => {
      if (!("transaction" in on)) throw new Error("Already in a transaction");
      return on.transaction((tx) => work(wrap(tx)));
    },
  };
}

export const emptyDb = (): Db => wrap(new PGlite());

export async function booksDb(): Promise<Db> {
  const db = emptyDb();
  await migrate(db);
  return db;
}
