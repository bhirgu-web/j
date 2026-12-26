import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Pool, QueryResult, QueryResultRow } from "pg";

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly pool: Pool | null;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    this.pool = connectionString
      ? new Pool({
          connectionString,
          max: Number(process.env.DB_POOL_MAX ?? 5),
          connectionTimeoutMillis: 5000,
          idleTimeoutMillis: 30000,
          ssl: process.env.DATABASE_SSL === "false" ? false : undefined,
        })
      : null;
  }

  get configured(): boolean {
    return this.pool !== null;
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values: readonly unknown[] = [],
  ): Promise<QueryResult<T>> {
    if (!this.pool) throw new Error("Database is not configured");
    return this.pool.query<T>(text, [...values]);
  }

  /** Run a transaction on one connection; READ COMMITTED gives each statement a fresh snapshot. */
  async transaction<T>(work: (client: import("pg").PoolClient) => Promise<T>): Promise<T> {
    if (!this.pool) throw new Error("Database is not configured");
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* preserve original failure */ }
      throw error;
    } finally {
      client.release();
    }
  }

  async checkConnection(): Promise<boolean> {
    if (!this.pool) return false;
    try {
      await this.pool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy() {
    await this.pool?.end();
  }
}
