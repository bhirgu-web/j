import assert from "node:assert/strict";
import test from "node:test";
import { EmailVerificationService } from "./email-verification.service";

function fakeDatabase(options: {
  issueRows?: { id: string }[];
  verifyRows?: { id: string }[];
} = {}) {
  const calls: { sql: string; values: unknown[] }[] = [];
  return {
    calls,
    database: {
      async query<T>(sql: string, values: unknown[] = []) {
        calls.push({ sql, values });
        const rows = sql.includes("WITH eligible") ? (options.issueRows ?? [{ id: "token-row" }]) : (options.verifyRows ?? [{ id: "user-row" }]);
        return { rows: rows as T[], rowCount: rows.length };
      },
    },
  };
}

test("issues a high-entropy raw token but persists only its SHA-256 hash", async () => {
  const fake = fakeDatabase();
  const service = new EmailVerificationService(fake.database as never);
  const token = await service.issue("user-1", "person@example.test");
  assert.ok(token);
  assert.match(token, /^[A-Za-z0-9_-]{40,50}$/);
  const call = fake.calls[0];
  assert.match(call.sql, /email_verification_tokens/);
  assert.match(call.sql, /created_at > now\(\) - interval '1 minute'/);
  assert.match(call.sql, /ON CONFLICT \(user_id\) WHERE consumed_at IS NULL DO NOTHING/);
  assert.equal(call.values[0], "user-1");
  assert.equal(call.values[1], "person@example.test");
  assert.notEqual(call.values[2], token);
  assert.equal(String(call.values[2]).length, 64);
  assert.equal(call.values[3], 30);
});

test("does not issue a token when the account is ineligible, rate-limited, or loses a concurrent insert race", async () => {
  const fake = fakeDatabase({ issueRows: [] });
  const service = new EmailVerificationService(fake.database as never);
  assert.equal(await service.issue("user-1", "person@example.test"), null);
});

test("verifies a token using its hash and one atomic consume/update statement", async () => {
  const fake = fakeDatabase();
  const service = new EmailVerificationService(fake.database as never);
  const token = "A".repeat(43);
  assert.equal(await service.verify(token), true);
  const call = fake.calls[0];
  assert.match(call.sql, /consumed_at IS NULL/);
  assert.match(call.sql, /expires_at > now\(\)/);
  assert.match(call.sql, /email_verified_at = COALESCE/);
  assert.match(call.sql, /users.status = 'active'/);
  assert.notEqual(call.values[0], token);
  assert.equal(String(call.values[0]).length, 64);
});

test("rejects malformed tokens without querying the database", async () => {
  const fake = fakeDatabase();
  const service = new EmailVerificationService(fake.database as never);
  assert.equal(await service.verify("not-a-token"), false);
  assert.equal(fake.calls.length, 0);
});

test("returns false when a token is expired, consumed, or unknown", async () => {
  const fake = fakeDatabase({ verifyRows: [] });
  const service = new EmailVerificationService(fake.database as never);
  assert.equal(await service.verify("B".repeat(43)), false);
});
