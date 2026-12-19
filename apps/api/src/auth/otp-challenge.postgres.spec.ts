import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { TooManyRequestsException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import {
  OtpChallengeService,
  OtpDeliveryPort,
  OtpDeliveryMessage,
} from "./otp-challenge.service";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for OTP PostgreSQL integration tests");
}
process.env.OTP_PEPPER = "ci-only-otp-pepper-value-with-at-least-32-bytes";

class CapturingDelivery extends OtpDeliveryPort {
  readonly messages: OtpDeliveryMessage[] = [];
  async send(message: OtpDeliveryMessage): Promise<void> {
    this.messages.push(message);
  }
}

const database = new DatabaseService();
const delivery = new CapturingDelivery();
const service = new OtpChallengeService(database, delivery);

after(async () => database.onModuleDestroy());

describe("OtpChallengeService PostgreSQL integration", () => {
  it("enforces a five-send rolling window per destination", async () => {
    const destination = `+${"91"}${Math.floor(6_000_000_000 + Math.random() * 3_999_999_999)}`;
    for (let i = 0; i < 5; i += 1) {
      await service.createChallenge(destination, "sms", "login");
    }
    await assert.rejects(
      () => service.createChallenge(destination, "sms", "login"),
      TooManyRequestsException,
    );
  });

  it("increments failed attempts and refuses the correct code after the fifth failure", async () => {
    const destination = `${randomUUID()}@example.test`;
    const created = await service.createChallenge(destination, "email", "login");
    const sent = delivery.messages.at(-1);
    assert.ok(sent);
    const wrongCode = sent.code === "000000" ? "000001" : "000000";
    for (let i = 0; i < 5; i += 1) {
      assert.equal(
        await service.verifyChallenge(created.challengeId, destination, "email", "login", wrongCode),
        false,
      );
    }
    assert.equal(
      await service.verifyChallenge(created.challengeId, destination, "email", "login", sent.code),
      false,
    );
  });

  it("consumes a valid OTP exactly once", async () => {
    const destination = `${randomUUID()}@example.test`;
    const created = await service.createChallenge(destination, "email", "registration");
    const sent = delivery.messages.at(-1);
    assert.ok(sent);
    assert.equal(
      await service.verifyChallenge(created.challengeId, destination, "email", "registration", sent.code),
      true,
    );
    assert.equal(
      await service.verifyChallenge(created.challengeId, destination, "email", "registration", sent.code),
      false,
    );
  });
});
