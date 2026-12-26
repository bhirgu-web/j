import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { AuthOtpService } from "./auth-otp.service";
import { DatabaseService } from "../database/database.service";

const enabled = Boolean(process.env.DATABASE_URL);
const pepper = "integration-test-pepper-at-least-32-bytes-long";
let database: DatabaseService;
let service: AuthOtpService;
const userIds: string[] = [];

before(() => {
  if (!enabled) return;
  process.env.OTP_PEPPER = pepper;
  database = new DatabaseService();
  service = new AuthOtpService(database, {
    send: async () => undefined,
  });
});

after(async () => {
  if (!enabled) return;
  for (const userId of userIds) {
    await database.query("DELETE FROM users WHERE id = $1", [userId]);
  }
  await database.onModuleDestroy();
});

async function createAccount(): Promise<{ userId: string; destination: string }> {
  const userId = randomUUID();
  const destination = `otp-${randomUUID()}@example.test`;
  await database.query(
    "INSERT INTO users (id, email, display_name, status) VALUES ($1, $2, $3, 'active')",
    [userId, destination, "OTP integration test"],
  );
  userIds.push(userId);
  return { userId, destination };
}

describe("AuthOtpService PostgreSQL concurrency", { skip: !enabled }, () => {
  it("serializes concurrent issuance and enforces three challenges per destination window", async () => {
    const { userId, destination } = await createAccount();
    const outcomes = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        service.createChallenge({ destination, channel: "email", purpose: "login", userId }),
      ),
    );

    assert.equal(outcomes.filter((item) => item.status === "fulfilled").length, 3);
    assert.equal(outcomes.filter((item) => item.status === "rejected").length, 5);
    const stored = await database.query(
      "SELECT count(*)::int AS total FROM auth_otp_challenges WHERE user_id = $1 AND destination = $2",
      [userId, destination],
    );
    assert.equal(stored.rows[0].total, 3);
  });

  it("caps concurrent invalid verification attempts at max_attempts", async () => {
    const { userId, destination } = await createAccount();
    let deliveredCode = "";
    const deliveryService = new AuthOtpService(database, {
      send: async ({ code }) => { deliveredCode = code; },
    });
    const { challengeId } = await deliveryService.createChallenge({
      destination, channel: "email", purpose: "login", userId,
    });

    const outcomes = await Promise.allSettled(
      Array.from({ length: 9 }, () =>
        service.verifyChallenge(challengeId, deliveredCode === "100000" ? "100001" : "100000", {
          destination, channel: "email", purpose: "login", userId,
        }),
      ),
    );

    assert.equal(outcomes.filter((item) => item.status === "fulfilled").length, 0);
    const stored = await database.query(
      "SELECT attempts, max_attempts FROM auth_otp_challenges WHERE id = $1",
      [challengeId],
    );
    assert.equal(stored.rows[0].attempts, 5);
    assert.equal(stored.rows[0].max_attempts, 5);
  });

  it("allows only one concurrent successful consumption of a challenge", async () => {
    const { userId, destination } = await createAccount();
    let deliveredCode = "";
    const deliveryService = new AuthOtpService(database, {
      send: async ({ code }) => { deliveredCode = code; },
    });
    const { challengeId } = await deliveryService.createChallenge({
      destination, channel: "email", purpose: "login", userId,
    });

    const outcomes = await Promise.allSettled(
      Array.from({ length: 9 }, () =>
        service.verifyChallenge(challengeId, deliveredCode, {
          destination, channel: "email", purpose: "login", userId,
        }),
      ),
    );

    assert.equal(outcomes.filter((item) => item.status === "fulfilled").length, 1);
    const stored = await database.query(
      "SELECT consumed_at FROM auth_otp_challenges WHERE id = $1",
      [challengeId],
    );
    assert.ok(stored.rows[0].consumed_at instanceof Date);
  });
});
