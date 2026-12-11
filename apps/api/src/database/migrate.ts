import "reflect-metadata";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";

async function migrate() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to run database migrations.");
  }

  const pool = new Pool({ connectionString, max: 1 });
  const client = await pool.connect();

  try {
    await client.query("SELECT pg_advisory_lock(742019261)");
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await client.query(
      "ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum_sha256 text",
    );

    const directory = join(__dirname, "../../database/migrations");
    const migrations = readdirSync(directory)
      .filter((name) => /^\\d+_[a-z0-9_]+\\.sql$/.test(name))
      .sort();

    for (const name of migrations) {
      const sql = readFileSync(join(directory, name), "utf8");
      const checksum = createHash("sha256").update(sql, "utf8").digest("hex");
      const existing = await client.query<{ checksum_sha256: string | null }>(
        "SELECT checksum_sha256 FROM schema_migrations WHERE name = $1",
        [name],
      );

      if (existing.rowCount) {
        const storedChecksum = existing.rows[0].checksum_sha256;
        if (storedChecksum && storedChecksum !== checksum) {
          throw new Error(
            `Migration drift detected for ${name}: the applied SQL no longer matches its recorded SHA-256 checksum.`,
          );
        }

        // Legacy rows predate checksums. Record a one-time baseline so future
        // edits to this migration are detected. This cannot prove its old
        // contents; the baseline is the file present during this upgrade.
        if (!storedChecksum) {
          await client.query(
            "UPDATE schema_migrations SET checksum_sha256 = $2 WHERE name = $1 AND checksum_sha256 IS NULL",
            [name, checksum],
          );
          console.warn(
            `Recorded a SHA-256 baseline for legacy migration: ${name}; historical contents cannot be verified.`,
          );
        } else {
          console.log(`Verified already applied migration: ${name}`);
        }
        continue;
      }

      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (name, checksum_sha256) VALUES ($1, $2)",
          [name, checksum],
        );
        await client.query("COMMIT");
        console.log(`Applied migration: ${name}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock(742019261)");
    } finally {
      client.release();
      await pool.end();
    }
  }
}

migrate().catch((error: unknown) => {
  console.error("Database migration failed:", error);
  process.exitCode = 1;
});
