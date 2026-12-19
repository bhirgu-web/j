import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  runMigrations,
  type MigrationClient,
  type MigrationPool,
} from "./migration-runner";

class FakeClient implements MigrationClient {
  calls: Array<{ sql: string; values?: unknown[] }> = [];
  released = false;
  failOn: string | undefined;
  existingRowCount = 0;
  failRollback = false;
  failUnlock = false;

  async query(sql: string, values?: unknown[]) {
    this.calls.push({ sql, values });
    if (sql.includes("pg_advisory_unlock") && this.failUnlock) {
      throw new Error("unlock failed");
    }
    if (sql === "ROLLBACK" && this.failRollback) {
      throw new Error("rollback failed");
    }
    if (this.failOn && sql.includes(this.failOn)) {
      throw new Error("query failed");
    }
    return {
      rowCount: sql.startsWith("SELECT name FROM schema_migrations")
        ? this.existingRowCount
        : 0,
    };
  }

  release() {
    this.released = true;
  }
}

class FakePool implements MigrationPool {
  connectCalls = 0;
  endCalls = 0;
  failConnect = false;
  constructor(readonly client: FakeClient) {}

  async connect() {
    this.connectCalls += 1;
    if (this.failConnect) throw new Error("connect failed");
    return this.client;
  }

  async end() {
    this.endCalls += 1;
  }
}

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), "karma-phal-migrations-"));
  writeFileSync(join(directory, "0001_core.sql"), "CREATE TABLE sample (id int);");
  writeFileSync(join(directory, "0002_more.sql"), "ALTER TABLE sample ADD COLUMN label text;");
  writeFileSync(join(directory, "README.md"), "not a migration");
  return directory;
}

test("acquires advisory lock, applies ordered migrations, and releases resources", async () => {
  const directory = fixture();
  const client = new FakeClient();
  const pool = new FakePool(client);
  try {
    await runMigrations(pool, directory, { log() {}, error() {} });
    const sql = client.calls.map((call) => call.sql);
    assert.ok(sql[0].includes("pg_advisory_lock"));
    assert.ok(sql.indexOf("CREATE TABLE sample (id int);") < sql.indexOf("ALTER TABLE sample ADD COLUMN label text;"));
    assert.equal(sql.filter((item) => item === "COMMIT").length, 2);
    assert.ok(sql.some((item) => item.includes("pg_advisory_unlock")));
    assert.equal(client.released, true);
    assert.equal(pool.endCalls, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("skips an already applied migration without opening a transaction", async () => {
  const directory = fixture();
  const client = new FakeClient();
  client.existingRowCount = 1;
  const pool = new FakePool(client);
  try {
    await runMigrations(pool, directory, { log() {}, error() {} });
    assert.equal(client.calls.filter((call) => call.sql === "BEGIN").length, 0);
    assert.equal(client.calls.filter((call) => call.sql === "COMMIT").length, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("rolls back a failed migration and preserves the original error", async () => {
  const directory = fixture();
  const client = new FakeClient();
  client.failOn = "CREATE TABLE sample";
  const pool = new FakePool(client);
  try {
    await assert.rejects(
      runMigrations(pool, directory, { log() {}, error() {} }),
      /query failed/,
    );
    assert.ok(client.calls.some((call) => call.sql === "ROLLBACK"));
    assert.equal(client.released, true);
    assert.equal(pool.endCalls, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("still releases client and pool when rollback itself fails", async () => {
  const directory = fixture();
  const client = new FakeClient();
  client.failOn = "CREATE TABLE sample";
  client.failRollback = true;
  const pool = new FakePool(client);
  try {
    await assert.rejects(
      runMigrations(pool, directory, { log() {}, error() {} }),
      /query failed/,
    );
    assert.equal(client.released, true);
    assert.equal(pool.endCalls, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("does not attempt unlock when lock acquisition fails", async () => {
  const directory = fixture();
  const client = new FakeClient();
  client.failOn = "pg_advisory_lock";
  const pool = new FakePool(client);
  try {
    await assert.rejects(
      runMigrations(pool, directory, { log() {}, error() {} }),
      /query failed/,
    );
    assert.equal(client.calls.some((call) => call.sql.includes("pg_advisory_unlock")), false);
    assert.equal(client.released, true);
    assert.equal(pool.endCalls, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("closes pool when client connection fails", async () => {
  const client = new FakeClient();
  const pool = new FakePool(client);
  pool.failConnect = true;
  await assert.rejects(
    runMigrations(pool, tmpdir(), { log() {}, error() {} }),
    /connect failed/,
  );
  assert.equal(client.released, false);
  assert.equal(pool.endCalls, 1);
});

test("attempts pool cleanup even if advisory unlock fails", async () => {
  const directory = fixture();
  const client = new FakeClient();
  client.failUnlock = true;
  const pool = new FakePool(client);
  try {
    await runMigrations(pool, directory, { log() {}, error() {} });
    assert.equal(client.released, true);
    assert.equal(pool.endCalls, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
