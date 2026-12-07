import { strict as assert } from "node:assert";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { InrWalletService } from "./inr-wallet.service";
import { InrWalletCheckoutService } from "./inr-wallet-checkout.service";

function createService() {
  return new InrWalletCheckoutService(
    {} as DatabaseService,
    {} as InrWalletService,
  ) as unknown as {
    signatureValid(rawBody: Buffer, timestamp: string, signature: string, secret: string): boolean;
  };
}

test("INR Cashfree webhook signature accepts the exact timestamp and raw body", () => {
  const rawBody = Buffer.from('{"type":"PAYMENT_SUCCESS_WEBHOOK","data":{"payment":{"cf_payment_id":123}}}');
  const timestamp = "1796515200";
  const secret = "kpfj-cashfree-webhook-test";
  const signature = createHmac("sha256", secret).update(timestamp + rawBody.toString("utf8")).digest("base64");
  assert.equal(createService().signatureValid(rawBody, timestamp, signature, secret), true);
});

test("INR Cashfree webhook signature rejects a modified body", () => {
  const original = Buffer.from('{"payment_status":"SUCCESS"}');
  const changed = Buffer.from('{"payment_status":"FAILED"}');
  const timestamp = "1796515200";
  const secret = "kpfj-cashfree-webhook-test";
  const signature = createHmac("sha256", secret).update(timestamp + original.toString("utf8")).digest("base64");
  assert.equal(createService().signatureValid(changed, timestamp, signature, secret), false);
});

test("INR Cashfree webhook signature rejects malformed headers", () => {
  const rawBody = Buffer.from("{}");
  assert.equal(createService().signatureValid(rawBody, "", "abc", "secret"), false);
  assert.equal(createService().signatureValid(rawBody, "1", "not-base64!", "secret"), false);
});
