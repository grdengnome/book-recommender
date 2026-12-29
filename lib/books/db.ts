// The one thing the books code asks of a database: run standard Postgres. The real connection and the
// in-memory one the tests use (tests/support/db.ts) both fit it, so nothing here names a provider.
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  // Runs a file of statements with no parameters.
  exec(sql: string): Promise<void>;
  // All or nothing: if `work` throws, nothing it did is kept.
  transaction<T>(work: (tx: Db) => Promise<T>): Promise<T>;
}
