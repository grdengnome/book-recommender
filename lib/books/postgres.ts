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
  // Always encrypted, and always checking it's really the host. Only these five parts of the address are
  // used, so nothing after a "?" can turn that off.
  const pool = new pg.Pool({
    host: url.hostname.replace(/^\[|\]$/g, ""), port: Number(url.port || 5432), database: decodeURIComponent(url.pathname.slice(1)),
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    ssl: LOCAL.has(url.hostname) ? false : { rejectUnauthorized: true }, max: connections,
    connectionTimeoutMillis: 15_000, query_timeout: 30_000, // a sleeping host needs a moment to wake
  });
  // A host that goes to sleep drops idle connections. The pool opens a new one, so that isn't an error.
  pool.on("error", () => {});
  const db: Db = {
    ...run(pool as unknown as Runner),
    transaction: async (work) => {
      const client = await pool.connect();
      let broken = false;
      // If the host hangs up partway, the next query fails and the transaction with it. Without a
      // listener, the hang-up itself would stop the whole program.
      const hungUp = () => { broken = true; };
      client.on("error", hungUp);
      try {
        await client.query("begin");
        const result = await work({ ...run(client), transaction: async () => { throw new Error("Already in a transaction"); } });
        await client.query("commit");
        return result;
      } catch (err) {
        await client.query("rollback").catch(() => { broken = true; });
        throw err;
      } finally {
        client.off("error", hungUp);
        client.release(broken); // a connection that can't undo is thrown away, never reused
      }
    },
  };
  return { db, close: () => pool.end() };
}
