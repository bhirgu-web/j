import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { AuthOtpService } from "./auth-otp.service";

const originalPepper = process.env.OTP_PEPPER;
const validId = "123e4567-e89b-12d3-a456-426614174000";
const testUserId = "123e4567-e89b-12d3-a456-426614174111";
const context = { destination: " USER@Example.COM ", channel: "email" as const, purpose: "login" as const, userId: testUserId };

function fakeDatabase(options: { insertRows?: Array<{ id: string; expires_at: Date }>; verifyRows?: Array<{ matched: boolean }>; fail?: boolean } = {}) {
  const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
  const databaseQuery = async (sql: string, values: readonly unknown[] = []) => {
    calls.push({ sql, values });
    if (options.fail) throw new Error("database failure");
    if (sql.startsWith("WITH recent")) {
      return { rowCount: options.insertRows?.length ?? 1, rows: options.insertRows ?? [{ id: validId, expires_at: new Date(Date.now() + 300_000) }] };
    }
    return { rowCount: 1, rows: options.verifyRows ?? [{ matched: true }] };
  };
  return {
    calls,
    database: {
      configured: true,
      transaction: async (work: (client: { query: (sql: string, values?: readonly unknown[]) => Promise<unknown> }) => Promise<unknown>) =>
        work({ query: async (sql, values) => {
          if (sql.startsWith("SELECT pg_advisory_xact_lock")) return { rows: [] };
          return databaseQuery(sql, values);
        } }),
      query: databaseQuery,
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
    const result = await service.createChallenge({ destination: "+919876543210", channel: "sms", purpose: "login", userId: testUserId });
    assert.equal(result.challengeId, validId);
    assert.match(delivery.sent[0].code, /^[0-9]{6}$/);
    assert.equal(fake.calls[0].values.includes(delivery.sent[0].code), false);
    assert.equal(fake.calls[0].values[1], "+919876543210");
    assert.equal(Buffer.isBuffer(fake.calls[0].values[4]), true);
    assert.equal((fake.calls[0].values[4] as Buffer).length, 32);
    assert.match(fake.calls[0].sql, /auth_otp_challenges/);
  });

  it("normalizes email addresses before persistence and delivery", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const delivery = fakeDelivery();
    const service = new AuthOtpService(fake.database as never, delivery.delivery);
    await service.createChallenge({ destination: context.destination, channel: "email", purpose: "login", userId: testUserId });
    assert.equal(fake.calls[0].values[1], "user@example.com");
    assert.equal(delivery.sent[0].destination, "user@example.com");
  });

  it("rejects malformed destinations and mismatched channels before database access", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const service = new AuthOtpService(fake.database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.createChallenge({ destination: "9876543210", channel: "sms", purpose: "login" }));
    await assert.rejects(() => service.createChallenge({ destination: "not-an-email", channel: "email", purpose: "login" }));
    await assert.rejects(() => service.createChallenge({ destination: "user@example.com", channel: "email", purpose: "phone_verification" }));
    assert.equal(fake.calls.length, 0);
  });

  it("fails closed when the server-side pepper is missing", async () => {
    delete process.env.OTP_PEPPER;
    const service = new AuthOtpService(fakeDatabase().database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.createChallenge({ destination: "a@example.com", channel: "email", purpose: "login", userId: testUserId }));
  });

  it("invalidates a challenge when delivery fails", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const service = new AuthOtpService(fake.database as never, fakeDelivery({ fail: true }).delivery);
    await assert.rejects(() => service.createChallenge({ destination: "a@example.com", channel: "email", purpose: "login", userId: testUserId }));
    assert.match(fake.calls[1].sql, /SET consumed_at = now\(\)/);
  });

  it("enforces the send limit when no challenge row is inserted", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const service = new AuthOtpService(fakeDatabase({ insertRows: [] }).database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.createChallenge({ destination: "a@example.com", channel: "email", purpose: "login", userId: testUserId }));
  });

  it("binds verification to the normalized destination, channel, and purpose", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const service = new AuthOtpService(fake.database as never, fakeDelivery().delivery);
    await service.verifyChallenge(validId, "123456", context);
    assert.match(fake.calls[0].sql, /destination = \$3/);
    assert.match(fake.calls[0].sql, /channel = \$4/);
    assert.match(fake.calls[0].sql, /purpose = \$5/);
    assert.equal(fake.calls[0].values[2], "user@example.com");
    assert.equal(fake.calls[0].values[3], "email");
    assert.equal(fake.calls[0].values[4], "login");
    assert.equal(Buffer.isBuffer(fake.calls[0].values[1]), true);
  });

  it("rejects mismatched context before querying", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const service = new AuthOtpService(fake.database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.verifyChallenge(validId, "123456", { ...context, purpose: "phone_verification" }));
    assert.equal(fake.calls.length, 0);
  });

  it("rejects incorrect, expired, consumed, or exhausted challenges", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const service = new AuthOtpService(fakeDatabase({ verifyRows: [] }).database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.verifyChallenge(validId, "123456", context));
  });

  it("rejects malformed challenge IDs and codes before querying", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const service = new AuthOtpService(fake.database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.verifyChallenge("bad-id", "123456", context));
    await assert.rejects(() => service.verifyChallenge(validId, "123", context));
    assert.equal(fake.calls.length, 0);
  });

  it("binds existing-account challenges to the server-resolved user ID", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const delivery = fakeDelivery();
    const service = new AuthOtpService(fake.database as never, delivery.delivery);
    const userId = testUserId;
    await service.createChallenge({
      destination: "+919876543210",
      channel: "sms",
      purpose: "login",
      userId,
    });
    assert.equal(fake.calls[0].values[0], userId);
    await service.verifyChallenge(validId, "123456", {
      destination: "+919876543210",
      channel: "sms",
      purpose: "login",
      userId,
    });
    assert.match(fake.calls[1].sql, /user_id IS NOT DISTINCT FROM \$6::uuid/);
    assert.equal(fake.calls[1].values[5], userId);
  });

  it("rejects malformed server-resolved account IDs before verification query", async () => {
    process.env.OTP_PEPPER = "test-only-pepper-with-at-least-32-bytes";
    const fake = fakeDatabase();
    const service = new AuthOtpService(fake.database as never, fakeDelivery().delivery);
    await assert.rejects(() => service.verifyChallenge(validId, "123456", {
      destination: "user@example.com",
      channel: "email",
      purpose: "login",
      userId: "not-a-uuid",
    }));
    assert.equal(fake.calls.length, 0);
  });

});
