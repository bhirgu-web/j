import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export interface MigrationQueryResult {
  rowCount: number | null;
}

export interface MigrationClient {
  query(sql: string, values?: unknown[]): Promise<MigrationQueryResult>;
  release(): void;
}

export interface MigrationPool {
  connect(): Promise<MigrationClient>;
  end(): Promise<void>;
}

export interface MigrationLogger {
  log(message: string): void;
  error(message: string): void;
}

const LOCK_ID = 742019261;
const defaultLogger: MigrationLogger = {
  log: (message) => console.log(message),
  error: (message) => console.error(message),
};

export async function runMigrations(
  pool: MigrationPool,
  directory: string,
  logger: MigrationLogger = defaultLogger,
): Promise<void> {
  let client: MigrationClient | undefined;
  let lockAcquired = false;

  try {
    client = await pool.connect();
    await client.query(`SELECT pg_advisory_lock(${LOCK_ID})`);
    lockAcquired = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const migrations = readdirSync(directory)
      .filter((name) => /^\\d+_[a-z0-9_]+\\.sql$/.test(name))
      .sort();

    for (const name of migrations) {
      const existing = await client.query(
        "SELECT name FROM schema_migrations WHERE name = $1",
        [name],
      );
      if (existing.rowCount) {
        logger.log(`Skipping already applied migration: ${name}`);
        continue;
      }

      const sql = readFileSync(join(directory, name), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (name) VALUES ($1)",
          [name],
        );
        await client.query("COMMIT");
        logger.log(`Applied migration: ${name}`);
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          logger.error("Migration rollback failed; the connection will be discarded.");
        }
        throw error;
      }
    }
  } finally {
    if (client) {
      if (lockAcquired) {
        try {
          await client.query(`SELECT pg_advisory_unlock(${LOCK_ID})`);
        } catch {
          logger.error("Could not release the migration advisory lock; closing the pool.");
        }
      }
      client.release();
    }
    await pool.end();
  }
}
