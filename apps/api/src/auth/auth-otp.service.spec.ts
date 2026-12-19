import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { AuthOtpService } from "./auth-otp.service";

const originalPepper = process.env.OTP_PEPPER;
const validId = "123e4567-e89b-12d3-a456-426614174000";

function fakeDatabase(options: {
  configured?: boolean;
  insertRows?: Array<{ id: string; expires_at: Date }>;
  verifyRows?: Array<{ matched: boolean }>;
  fail?: boolean;
} = {}) {
  const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
  return {
    calls,
    database: {
      configured: options.configured ?? true,
      query: async (sql: string, values: readonly unknown[] = []) => {
        calls.push({ sql, values });
        if (options.fail) throw new Error("database failure");
        if (sql.startsWith("WITH destination_lock")) {
          return { rowCount: options.insertRows?.length ?? 1, rows: options.insertRows ?? [{ id: validId, expires_at: new Date(Date.now() + 300_000) }] };
        }
        return { rowCount: 1, rows: options.verifyRows ?? [{ matched: true }] };
      },
    },
  };
}

function fakeDelivery(options: { fail?: boolean } = {}) {
  const sent: Array<{ destination: string; channel: string; code: string; purpose: string }> = [];
  return {
    sent,
    delivery: {
      send: async (input: { destination: string; channel: "sms" | "email"; code: string; purpose: "login" | "registration" | "phone_verification" | "email_verification" }) => {
        sent.push(input);
        if (options.fail) throw new Error("delivery unavailable");
      },
    },
  };
}

afterEach(() => {
  if (originalPepper === undefined) delete process.env.OTP_PEPPER;
  else process.env.OTP_PEPPER = originalPepper;
});

describe("AuthOtpService", () => {
  it("stores only a peppered digest and delivers a six-digit code", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const delivery = fakeDelivery();
    const service = new AuthOtpService(fake.database as never, delivery.delivery);
    const result = await service.createChallenge({ destination: "+919876543210", channel: "sms", purpose: "login" });

    assert.equal(result.challengeId, validId);
    assert.match(delivery.sent[0].code, /^[0-9]{6}$/);
    assert.equal(fake.calls[0].values.includes(delivery.sent[0].code), false);
    assert.equal(Buffer.isBuffer(fake.calls[0].values[3]), true);
    assert.equal((fake.calls[0].values[3] as Buffer).length, 32);
    assert.match(fake.calls[0].sql, /pg_advisory_xact_lock/);
    assert.equal(fake.calls[0].values[4], 5);
    assert.equal(fake.calls[0].values[6], 3);
  });

  it("normalizes email addresses before persistence and delivery", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const delivery = fakeDelivery();
    const service = new AuthOtpService(fake.database as never, delivery.delivery);
    await service.createChallenge({ destination: "  USER@Example.COM  ", channel: "email", purpose: "email_verification" });
    assert.equal(fake.calls[0].values[0], "user@example.com");
    assert.equal(delivery.sent[0].destination, "user@example.com");
  });

  it("rejects malformed destinations and mismatched verification channels before database access", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const delivery = fakeDelivery();
    const service = new AuthOtpService(fake.database as never, delivery.delivery);
    await assert.rejects(() => service.createChallenge({ destination: "9876543210", channel: "sms", purpose: "login" }));
    await assert.rejects(() => service.createChallenge({ destination: "not-an-email", channel: "email", purpose: "login" }));
    await assert.rejects(() => service.createChallenge({ destination: "user@example.com", channel: "email", purpose: "phone_verification" }));
    await assert.rejects(() => service.createChallenge({ destination: "+919876543210", channel: "sms", purpose: "email_verification" }));
    assert.equal(fake.calls.length, 0);
    assert.equal(delivery.sent.length, 0);
  });

  it("fails closed when the server-side pepper is missing or too short", async () => {
    delete process.env.OTP_PEPPER;
    const service = new AuthOtpService(fakeDatabase().database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.createChallenge({ destination: "a@example.com", channel: "email", purpose: "login" }));
  });

  it("does not create a usable challenge when delivery fails", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const service = new AuthOtpService(fake.database as never, fakeDelivery({ fail: true }).delivery);
    await assert.rejects(() => service.createChallenge({ destination: "a@example.com", channel: "email", purpose: "login" }));
    assert.match(fake.calls[1].sql, /SET consumed_at = now\(\)/);
  });

  it("enforces the send limit when the database returns no inserted row", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const service = new AuthOtpService(fakeDatabase({ insertRows: [] }).database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.createChallenge({ destination: "a@example.com", channel: "email", purpose: "login" }));
  });

  it("consumes a valid OTP atomically and never returns the code", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const service = new AuthOtpService(fake.database as never, fakeDelivery().delivery);
    await service.verifyChallenge(validId, "123456");
    assert.match(fake.calls[0].sql, /attempts = CASE/);
    assert.match(fake.calls[0].sql, /consumed_at IS NULL/);
    assert.equal(Buffer.isBuffer(fake.calls[0].values[1]), true);
  });

  it("rejects incorrect, expired, consumed, or exhausted challenges", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const service = new AuthOtpService(fakeDatabase({ verifyRows: [] }).database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.verifyChallenge(validId, "123456"));
  });

  it("rejects malformed challenge IDs and codes before querying", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const service = new AuthOtpService(fake.database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.verifyChallenge("bad-id", "123"));
    assert.equal(fake.calls.length, 0);
  });
});
