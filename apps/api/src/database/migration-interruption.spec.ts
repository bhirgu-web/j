import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import test from "node:test";
import { applyMigrationTransaction } from "./apply-migration-transaction";
import { calculateMigrationChecksum } from "./migration-checksum";

const connectionString = process.env.DATABASE_URL;
const localDatabaseOnly = (() => {
  if (!connectionString) return false;
  try {
    const hostname = new URL(connectionString).hostname;
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  } catch {
    return false;
  }
})();
const skipReason = "Requires DATABASE_URL pointing to a local disposable PostgreSQL instance.";

async function withIsolatedSchema(run: (pool: Pool, schema: string) => Promise<void>) {
  assert.ok(connectionString, "DATABASE_URL must be configured");
  const pool = new Pool({ connectionString, max: 3 });
  const schema = `migration_recovery_${randomUUID().replaceAll("-", "")}`;
  const admin = await pool.connect();
  try {
    await admin.query(`CREATE SCHEMA "${schema}"`);
    await run(pool, schema);
  } finally {
    await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined);
    admin.release();
    await pool.end();
  }
}

test("failed migration rolls back DDL and does not record migration history", {
  skip: !localDatabaseOnly && skipReason,
}, async () => {
  await withIsolatedSchema(async (pool, schema) => {
    const client = await pool.connect();
    try {
      await client.query(`SET search_path TO "${schema}"`);
      await client.query(`
        CREATE TABLE schema_migrations (
          name text PRIMARY KEY,
          checksum_sha256 text NOT NULL
        )
      `);

      await assert.rejects(
        applyMigrationTransaction(
          client,
          "9000_intentionally_failing.sql",
          "CREATE TABLE partial_ddl (id integer); INSERT INTO partial_ddl VALUES (1); SELECT 1 / 0;",
          calculateMigrationChecksum("CREATE TABLE partial_ddl (id integer); INSERT INTO partial_ddl VALUES (1); SELECT 1 / 0;"),
        ),
        /division by zero/i,
      );

      const table = await client.query<{ relation: string | null }>(
        "SELECT to_regclass('partial_ddl')::text AS relation",
      );
      const history = await client.query(
        "SELECT name FROM schema_migrations WHERE name = $1",
        ["9000_intentionally_failing.sql"],
      );
      assert.equal(table.rows[0].relation, null, "partial DDL must be rolled back");
      assert.equal(history.rowCount, 0, "failed migration must not be recorded");
    } finally {
      client.release();
    }
  });
});

test("disconnect during an open migration transaction rolls back and releases its advisory lock", {
  skip: !localDatabaseOnly && skipReason,
}, async () => {
  await withIsolatedSchema(async (pool, schema) => {
    const lockId = String(randomInt(1, 2_000_000_000));
    const interrupted = await pool.connect();
    await interrupted.query(`SET search_path TO "${schema}"`);
    await interrupted.query("SELECT pg_advisory_lock($1::bigint)", [lockId]);
    await interrupted.query("BEGIN");
    await interrupted.query("CREATE TABLE interrupted_ddl (id integer)");

    // Destroying the client socket models the database-side effect of a
    // process being terminated while its PostgreSQL transaction is open.
    interrupted.release(true);

    const observer = await pool.connect();
    try {
      await observer.query(`SET search_path TO "${schema}"`);
      let lockAcquired = false;
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const result = await observer.query<{ acquired: boolean }>(
          "SELECT pg_try_advisory_lock($1::bigint) AS acquired",
          [lockId],
        );
        if (result.rows[0].acquired) {
          lockAcquired = true;
          break;
        }
        await delay(50);
      }

      assert.equal(lockAcquired, true, "server must release the session advisory lock after disconnect");
      await observer.query("SELECT pg_advisory_unlock($1::bigint)", [lockId]);

      const table = await observer.query<{ relation: string | null }>(
        "SELECT to_regclass('interrupted_ddl')::text AS relation",
      );
      assert.equal(table.rows[0].relation, null, "DDL from the interrupted transaction must be rolled back");
    } finally {
      observer.release();
    }
  });
});
