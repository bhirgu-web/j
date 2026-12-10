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
      if (sql.includes("DELETE FROM auth_sessions")) return { rows: [], rowCount: 8 };
      if (sql.includes("DELETE FROM auth_login_attempts")) return { rows: [], rowCount: 3 };
      if (sql.includes("DELETE FROM kundli_preview_rate_limits")) return { rows: [], rowCount: 2 };
      if (sql.includes("DELETE FROM customer_otp_challenges")) return { rows: [], rowCount: 4 };
      if (sql.includes("DELETE FROM customer_otp_rate_limits")) return { rows: [], rowCount: 5 };
      if (sql.includes("DELETE FROM pandit_otp_challenges")) return { rows: [], rowCount: 6 };
      if (sql.includes("DELETE FROM pandit_otp_rate_limits")) return { rows: [], rowCount: 7 };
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
  const previousFlag = process.env.SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED;
  process.env.SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED = "true";
  const fake = fakeDatabase();
  const worker = new SecurityTransientDataCleanupWorker(fake.database);
  const result = await worker.cleanupExpiredRows();

  assert.deepEqual(result, {
    locked: true,
    expiredSessionsDeleted: 8,
    authAttemptsDeleted: 3,
    kundliQuotaRowsDeleted: 2,
    customerOtpChallengesDeleted: 4,
    customerOtpRateLimitsDeleted: 5,
    panditOtpChallengesDeleted: 6,
    panditOtpRateLimitsDeleted: 7,
  });

  assert.ok(fake.statements[1].includes("locked_until IS NOT NULL AND locked_until <= now()"));
  assert.ok(fake.statements[1].includes("locked_until IS NULL AND window_started_at <= now() - interval '15 minutes'"));
  assert.match(fake.statements[1], /ORDER BY updated_at ASC\s+LIMIT 500\s+FOR UPDATE SKIP LOCKED/);
  assert.ok(fake.statements[2].includes("window_started_at <= now() - interval '15 minutes'"));
  assert.match(fake.statements[2], /ORDER BY window_started_at ASC\s+LIMIT 500\s+FOR UPDATE SKIP LOCKED/);

  const otpCleanupStatements = fake.statements.slice(4, 8);
  assert.equal(otpCleanupStatements.length, 4);
  for (const sql of otpCleanupStatements) {
    assert.match(sql, /interval '24 hours'/);
    assert.match(sql, /LIMIT 500\s+FOR UPDATE SKIP LOCKED/);
  }
  assert.ok(fake.statements[3].includes("customer_otp_challenges"));
  assert.ok(fake.statements[3].includes("created_at <"));
  assert.ok(fake.statements[4].includes("customer_otp_rate_limits"));
  assert.ok(fake.statements[4].includes("updated_at <"));
  assert.ok(fake.statements[5].includes("pandit_otp_challenges"));
  assert.ok(fake.statements[5].includes("created_at <"));
  assert.ok(fake.statements[6].includes("pandit_otp_rate_limits"));
  assert.ok(fake.statements[6].includes("updated_at <"));
  assert.ok(fake.statements[8].includes("pg_advisory_unlock(73190422"));
  assert.equal(fake.wasReleased(), true);
  if (previousFlag === undefined) delete process.env.SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED;
  else process.env.SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED = previousFlag;
});

test("cleanup skips work when another instance owns the advisory lock", async () => {
  const fake = fakeDatabase(false);
  const worker = new SecurityTransientDataCleanupWorker(fake.database);
  const result = await worker.cleanupExpiredRows();

  assert.deepEqual(result, {
    locked: false,
    expiredSessionsDeleted: 0,
    authAttemptsDeleted: 0,
    kundliQuotaRowsDeleted: 0,
    customerOtpChallengesDeleted: 0,
    customerOtpRateLimitsDeleted: 0,
    panditOtpChallengesDeleted: 0,
    panditOtpRateLimitsDeleted: 0,
  });
  assert.equal(fake.statements.length, 1);
  assert.equal(fake.wasReleased(), true);
});

test("OTP cleanup remains scheduled when optional security cleanup is disabled", async () => {
  const previousFlag = process.env.SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED;
  delete process.env.SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED;
  const fake = fakeDatabase();
  const worker = new SecurityTransientDataCleanupWorker(fake.database);
  const result = await worker.cleanupExpiredRows();

  assert.deepEqual(result, {
    locked: true,
    expiredSessionsDeleted: 8,
    authAttemptsDeleted: 0,
    kundliQuotaRowsDeleted: 0,
    customerOtpChallengesDeleted: 4,
    customerOtpRateLimitsDeleted: 5,
    panditOtpChallengesDeleted: 6,
    panditOtpRateLimitsDeleted: 7,
  });
  assert.equal(fake.statements.length, 7);
  assert.ok(fake.statements.every((sql) => !sql.includes("auth_login_attempts") && !sql.includes("kundli_preview_rate_limits")));
  if (previousFlag === undefined) delete process.env.SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED;
  else process.env.SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED = previousFlag;
});
