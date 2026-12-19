import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { ServiceUnavailableException, TooManyRequestsException } from "@nestjs/common";
import { OtpChallengeService, OtpDeliveryPort, OtpDeliveryMessage } from "./otp-challenge.service";

const originalPepper = process.env.OTP_PEPPER;
const pepper = "test-only-otp-pepper-with-at-least-32-bytes";
const id = "d2719b8a-4c0d-4e6f-9c3b-0e4e5b4a6f10";

afterEach(() => {
  if (originalPepper === undefined) delete process.env.OTP_PEPPER;
  else process.env.OTP_PEPPER = originalPepper;
});

function setup(options: {
  configured?: boolean;
  sendFailure?: boolean;
  queryFailure?: boolean;
  verify?: boolean;
  rateLimited?: boolean;
} = {}) {
  const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
  const messages: OtpDeliveryMessage[] = [];
  const database = {
    configured: options.configured ?? true,
    query: async (sql: string, values: readonly unknown[] = []) => {
      calls.push({ sql, values });
      if (options.queryFailure) throw new Error("database failure");
      if (sql.includes("auth_otp_request_limits")) return { rows: [{ allowed: !options.rateLimited }] };
      if (sql.includes("RETURNING (candidate.code_digest")) {
        return { rows: options.verify ? [{ verified: true }] : [] };
      }
      return { rows: [], rowCount: 1 };
    },
  };
  class Delivery extends OtpDeliveryPort {
    async send(message: OtpDeliveryMessage) {
      messages.push(message);
      if (options.sendFailure) throw new Error("provider unavailable");
    }
  }
  return { service: new OtpChallengeService(database as never, new Delivery()), calls, messages };
}

describe("OtpChallengeService", () => {
  it("stores only an HMAC digest and sends a six-digit code through the delivery port", async () => {
    process.env.OTP_PEPPER = pepper;
    const fake = setup();
    const created = await fake.service.createChallenge("+919876543210", "sms", "login");
    assert.match(created.challengeId, /^[0-9a-f-]{36}$/i);
    assert.equal(fake.messages.length, 1);
    assert.match(fake.messages[0].code, /^[0-9]{6}$/);
    assert.ok(Buffer.isBuffer(fake.calls[0].values[0]));
    assert.ok(Buffer.isBuffer(fake.calls[1].values[4]));
    assert.equal((fake.calls[1].values[4] as Buffer).length, 32);
    assert.equal(JSON.stringify(fake.calls[1].values).includes(fake.messages[0].code), false);
    assert.equal(created.expiresAt.getTime() - Date.now() <= 5 * 60 * 1000, true);
  });


  it("throttles after five OTP sends in a rolling fifteen-minute window", async () => {
    process.env.OTP_PEPPER = pepper;
    const fake = setup({ rateLimited: true });
    await assert.rejects(
      () => fake.service.createChallenge("+919876543210", "sms", "login"),
      TooManyRequestsException,
    );
    assert.equal(fake.calls.length, 1);
    assert.match(fake.calls[0].sql, /ON CONFLICT/);
    assert.match(fake.calls[0].sql, /interval '15 minutes'/);
    assert.equal(fake.calls[0].values[0] instanceof Buffer, true);
  });

  it("fails closed without a sufficiently long server pepper", async () => {
    delete process.env.OTP_PEPPER;
    const fake = setup();
    await assert.rejects(
      () => fake.service.createChallenge("+919876543210", "sms", "login"),
      ServiceUnavailableException,
    );
    assert.equal(fake.calls.length, 0);
  });

  it("rejects malformed destinations and channel-purpose mismatches", async () => {
    process.env.OTP_PEPPER = pepper;
    const fake = setup();
    await assert.rejects(() => fake.service.createChallenge("9876543210", "sms", "login"), TypeError);
    await assert.rejects(() => fake.service.createChallenge("person@example.com", "email", "phone_verification"), TypeError);
    assert.equal(fake.calls.length, 0);
  });

  it("invalidates a challenge when delivery fails and does not return its code", async () => {
    process.env.OTP_PEPPER = pepper;
    const fake = setup({ sendFailure: true });
    await assert.rejects(
      () => fake.service.createChallenge("+919876543210", "sms", "login"),
      ServiceUnavailableException,
    );
    assert.equal(fake.calls.length, 2);
    assert.match(fake.calls[1].sql, /SET consumed_at = now\(\)/);
  });

  it("verifies with a single atomic row-locking update and consumes only a correct code", async () => {
    process.env.OTP_PEPPER = pepper;
    const fake = setup({ verify: true });
    assert.equal(
      await fake.service.verifyChallenge(id, "+919876543210", "sms", "login", "123456"),
      true,
    );
    assert.match(fake.calls[0].sql, /FOR UPDATE/);
    assert.match(fake.calls[0].sql, /attempts = CASE/);
    assert.match(fake.calls[0].sql, /consumed_at = CASE/);
    assert.equal(fake.calls[0].values[4] instanceof Buffer, true);
  });

  it("returns false for malformed or incorrect codes without a database write", async () => {
    process.env.OTP_PEPPER = pepper;
    const fake = setup();
    assert.equal(await fake.service.verifyChallenge(id, "+919876543210", "sms", "login", "12345"), false);
    assert.equal(await fake.service.verifyChallenge("bad-id", "+919876543210", "sms", "login", "123456"), false);
    assert.equal(fake.calls.length, 0);
  });

  it("fails closed on database errors", async () => {
    process.env.OTP_PEPPER = pepper;
    const fake = setup({ queryFailure: true });
    await assert.rejects(
      () => fake.service.createChallenge("+919876543210", "sms", "login"),
      ServiceUnavailableException,
    );
  });
});
