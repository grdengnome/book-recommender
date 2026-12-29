// The real connection: any hosted Postgres, reached by its address. Only the address says which host.
import pg from "pg";
import type { Db } from "./db";

type Runner = Pick<pg.PoolClient, "query">;

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);

const run = (on: Runner): Pick<Db, "query" | "exec"> => ({
  query: async <T,>(sql: string, params?: unknown[]) => (await on.query(sql, params)).rows as T[],
  exec: async (sql) => void (await on.query(sql)),
});

export function openBooks(address: string, { connections = 1 } = {}): { db: Db; close(): Promise<void> } {
  const url = new URL(address);
  // Always encrypted, and always checking it's really the host: the address can't turn that off.
  const local = LOCAL.has(url.hostname);
  for (const setting of ["sslmode", "channel_binding"]) url.searchParams.delete(setting);
  const pool = new pg.Pool({
    connectionString: url.href, ssl: local ? false : { rejectUnauthorized: true }, max: connections,
    connectionTimeoutMillis: 15_000, query_timeout: 30_000, // a sleeping host needs a moment to wake
  });
  // A host that goes to sleep drops idle connections. The pool opens a new one, so that isn't an error.
  pool.on("error", () => {});
  const db: Db = {
    ...run(pool as unknown as Runner),
    transaction: async (work) => {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query("begin");
        const result = await work({ ...run(client), transaction: async () => { throw new Error("Already in a transaction"); } });
        await client.query("commit");
        return result;
      } catch (err) {
        await client.query("rollback").catch(() => { broken = true; });
        throw err;
      } finally {
        client.release(broken); // a connection that can't undo is thrown away, never reused
      }
    },
  };
  return { db, close: () => pool.end() };
}
