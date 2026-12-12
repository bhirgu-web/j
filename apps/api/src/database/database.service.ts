import { Injectable, OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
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
    sql: string,
    values: unknown[] = [],
  ): Promise<QueryResult<T>> {
    if (!this.pool) throw new ServiceUnavailableException("Database is not configured.");
    return this.pool.query<T>(sql, values);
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
