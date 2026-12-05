import { strict as assert } from "node:assert";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { CoinWalletService } from "./coin-wallet.service";
import { CoinCheckoutService } from "./coin-checkout.service";

function service() {
  return new CoinCheckoutService(
    {} as DatabaseService,
    {} as CoinWalletService,
  ) as unknown as {
    validSignature(rawBody: Buffer, timestamp: string, signature: string, secret: string): boolean;
  };
}

test("Cashfree webhook signature accepts timestamp plus exact raw body", () => {
  const rawBody = Buffer.from('{"type":"PAYMENT_SUCCESS_WEBHOOK","data":{"payment":{"cf_payment_id":123}}}');
  const timestamp = "1796515200";
  const secret = "cashfree-webhook-test-secret";
  const signature = createHmac("sha256", secret)
    .update(timestamp + rawBody.toString("utf8"))
    .digest("base64");

  assert.equal(service().validSignature(rawBody, timestamp, signature, secret), true);
});

test("Cashfree webhook signature rejects a modified body", () => {
  const original = Buffer.from('{"payment_status":"SUCCESS"}');
  const changed = Buffer.from('{"payment_status":"FAILED"}');
  const timestamp = "1796515200";
  const secret = "cashfree-webhook-test-secret";
  const signature = createHmac("sha256", secret)
    .update(timestamp + original.toString("utf8"))
    .digest("base64");

  assert.equal(service().validSignature(changed, timestamp, signature, secret), false);
});

test("Cashfree webhook signature rejects missing or malformed headers", () => {
  const rawBody = Buffer.from("{}");
  assert.equal(service().validSignature(rawBody, "", "abc", "secret"), false);
  assert.equal(service().validSignature(rawBody, "1", "not a signature", "secret"), false);
});
