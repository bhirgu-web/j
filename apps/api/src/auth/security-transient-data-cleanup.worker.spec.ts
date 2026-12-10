import { strict as assert } from "node:assert";
import { test } from "node:test";
import { SecurityTransientDataCleanupWorker } from "./security-transient-data-cleanup.worker";
import { DatabaseService } from "../database/database.service";

function fakeDatabase(locked = true) {
  const statements: string[] = [];
  let released = false;
  const client = {
    async query(sql: string) {
      statements.push(sql);
      if (sql.includes("pg_try_advisory_lock")) return { rows: [{ locked }], rowCount: 1 };
      if (sql.includes("DELETE FROM auth_login_attempts")) return { rows: [], rowCount: 3 };
      if (sql.includes("DELETE FROM kundli_preview_rate_limits")) return { rows: [], rowCount: 2 };
      return { rows: [], rowCount: 1 };
    },
    release() { released = true; },
  };
  const database = {
    getPool: () => ({ connect: async () => client }),
  } as unknown as DatabaseService;
  return { database, statements, wasReleased: () => released };
}

test("cleanup uses a cross-instance advisory lock and bounded expiry-only deletes", async () => {
  const fake = fakeDatabase();
  const worker = new SecurityTransientDataCleanupWorker(fake.database);
  const result = await worker.cleanupExpiredRows();

  assert.deepEqual(result, {
    locked: true,
    authAttemptsDeleted: 3,
    kundliQuotaRowsDeleted: 2,
  });
  assert.ok(fake.statements[1].includes("locked_until IS NOT NULL AND locked_until <= now()"));
  assert.ok(fake.statements[1].includes("locked_until IS NULL AND window_started_at <= now() - interval '15 minutes'"));
  assert.ok(fake.statements[1].includes("ORDER BY updated_at ASC\\n           LIMIT 500\\n           FOR UPDATE SKIP LOCKED"));
  assert.ok(fake.statements[2].includes("window_started_at <= now() - interval '15 minutes'"));
  assert.ok(fake.statements[2].includes("ORDER BY window_started_at ASC\\n           LIMIT 500\\n           FOR UPDATE SKIP LOCKED"));
  assert.ok(fake.statements[3].includes("pg_advisory_unlock(73190422)"));
  assert.equal(fake.wasReleased(), true);
});

test("cleanup skips work when another instance owns the advisory lock", async () => {
  const fake = fakeDatabase(false);
  const worker = new SecurityTransientDataCleanupWorker(fake.database);
  const result = await worker.cleanupExpiredRows();

  assert.deepEqual(result, {
    locked: false,
    authAttemptsDeleted: 0,
    kundliQuotaRowsDeleted: 0,
  });
  assert.equal(fake.statements.length, 1);
  assert.equal(fake.wasReleased(), true);
});
