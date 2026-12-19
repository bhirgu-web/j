import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
import test from "node:test";
import { runMigrations } from "./migration-runner";

const connectionString = process.env.DATABASE_URL;

test("PostgreSQL migration integration", { skip: !connectionString }, async (t) => {
  const pool = new Pool({ connectionString, max: 4 });
  const directory = mkdtempSync(join(tmpdir(), "karma-phal-pg-migrations-"));
  const tableName = `migration_probe_${process.pid}_${Date.now()}`;
  const quote = (name: string) => '"' + name.replaceAll('"', '""') + '"';

  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    await pool.query("DELETE FROM schema_migrations WHERE name LIKE $1", ["9%_integration.sql"]);

    await t.test("applies a migration once and skips it on rerun", async () => {
      writeFileSync(join(directory, "9001_integration.sql"),
        `CREATE TABLE ${quote(tableName)} (id integer PRIMARY KEY);`);
      await runMigrations(new Pool({ connectionString, max: 1 }), directory, { log() {}, error() {} });
      await runMigrations(new Pool({ connectionString, max: 1 }), directory, { log() {}, error() {} });
      const relation = await pool.query("SELECT to_regclass($1) AS relation", [tableName]);
      assert.equal(relation.rows[0]?.relation, tableName);
      const applied = await pool.query("SELECT count(*)::int AS count FROM schema_migrations WHERE name = $1", ["9001_integration.sql"]);
      assert.equal(applied.rows[0]?.count, 1);
    });

    await t.test("serializes concurrent runners with the PostgreSQL advisory lock", async () => {
      writeFileSync(join(directory, "9002_integration.sql"),
        `SELECT pg_sleep(0.25); CREATE TABLE ${quote(tableName + "_concurrent")} (id integer PRIMARY KEY);`);
      await Promise.all([
        runMigrations(new Pool({ connectionString, max: 1 }), directory, { log() {}, error() {} }),
        runMigrations(new Pool({ connectionString, max: 1 }), directory, { log() {}, error() {} }),
      ]);
      const applied = await pool.query("SELECT count(*)::int AS count FROM schema_migrations WHERE name = $1", ["9002_integration.sql"]);
      assert.equal(applied.rows[0]?.count, 1);
      const relation = await pool.query("SELECT to_regclass($1) AS relation", [tableName + "_concurrent"]);
      assert.equal(relation.rows[0]?.relation, tableName + "_concurrent");
    });

    await t.test("rolls back DDL and migration bookkeeping after SQL failure", async () => {
      writeFileSync(join(directory, "9003_integration.sql"),
        `CREATE TABLE ${quote(tableName + "_rollback")} (id integer); THIS IS NOT VALID SQL;`);
      await assert.rejects(runMigrations(new Pool({ connectionString, max: 1 }), directory, { log() {}, error() {} }));
      const relation = await pool.query("SELECT to_regclass($1) AS relation", [tableName + "_rollback"]);
      assert.equal(relation.rows[0]?.relation, null);
      const applied = await pool.query("SELECT count(*)::int AS count FROM schema_migrations WHERE name = $1", ["9003_integration.sql"]);
      assert.equal(applied.rows[0]?.count, 0);
    });
  } finally {
    await pool.query("DELETE FROM schema_migrations WHERE name LIKE $1", ["9%_integration.sql"]).catch(() => undefined);
    for (const suffix of ["", "_concurrent", "_rollback"]) {
      await pool.query("DROP TABLE IF EXISTS " + quote(tableName + suffix)).catch(() => undefined);
    }
    await pool.end();
    rmSync(directory, { recursive: true, force: true });
  }
});
