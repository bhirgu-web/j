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


test("Cashfree reconciliation keeps pending provider payments unresolved", async () => {
  const originalFetch = globalThis.fetch;
  const database = {
    query: async () => ({
      rows: [{
        purchase_id: "purchase-1", purchase_status: "pending", customer_id: "customer-1",
        payment_id: "payment-1", payment_status: "needs_reconciliation", amount_paise: "100",
        attempt_id: "attempt-1", attempt_status: "needs_reconciliation",
        provider_order_id: "KPFJ-ORDER-1", provider_payment_id: null,
      }],
    }),
  } as unknown as DatabaseService;
  const wallet = { creditCapturedPurchase: async () => ({ balanceAfter: 10 }) } as unknown as CoinWalletService;
  const checkout = new CoinCheckoutService(database, wallet);
  process.env.CASHFREE_CLIENT_ID = "test-client";
  process.env.CASHFREE_CLIENT_SECRET = "test-secret";
  process.env.CASHFREE_ENVIRONMENT = "sandbox";
  globalThis.fetch = (async () => new Response(JSON.stringify([
    { cf_payment_id: 10, payment_status: "PENDING", payment_amount: 1, payment_currency: "INR" },
  ]), { status: 200 })) as typeof fetch;
  try {
    const result = await checkout.reconcileCashfreePurchase("customer-1", "purchase-1");
    assert.equal(result.status, "needs_reconciliation");
    assert.equal(result.credited, false);
    assert.equal(result.actionRequired, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Cashfree reconciliation credits a verified successful payment idempotently", async () => {
  const originalFetch = globalThis.fetch;
  const statements: string[] = [];
  const client = {
    query: async (sql: string) => { statements.push(sql); return { rows: [{ id: "payment-1", status: "pending" }] }; },
    release: () => undefined,
  };
  const database = {
    query: async () => ({
      rows: [{
        purchase_id: "purchase-1", purchase_status: "pending", customer_id: "customer-1",
        payment_id: "payment-1", payment_status: "needs_reconciliation", amount_paise: "100",
        attempt_id: "attempt-1", attempt_status: "needs_reconciliation",
        provider_order_id: "KPFJ-ORDER-1", provider_payment_id: null,
      }],
    }),
    getPool: () => ({ connect: async () => client }),
  } as unknown as DatabaseService;
  let credited = false;
  const wallet = {
    creditCapturedPurchase: async (input: { customerId: string; purchaseOrderId: string; paymentId: string; idempotencyKey: string }) => {
      credited = input.customerId === "customer-1" && input.purchaseOrderId === "purchase-1" &&
        input.paymentId === "payment-1" && input.idempotencyKey === "cashfree-purchase-credit-payment-1";
      return { balanceAfter: 10 };
    },
  } as unknown as CoinWalletService;
  const checkout = new CoinCheckoutService(database, wallet);
  process.env.CASHFREE_CLIENT_ID = "test-client";
  process.env.CASHFREE_CLIENT_SECRET = "test-secret";
  process.env.CASHFREE_ENVIRONMENT = "sandbox";
  globalThis.fetch = (async () => new Response(JSON.stringify([
    { cf_payment_id: 12345, payment_status: "SUCCESS", payment_amount: 1, payment_currency: "INR" },
  ]), { status: 200 })) as typeof fetch;
  try {
    const result = await checkout.reconcileCashfreePurchase("customer-1", "purchase-1");
    assert.equal(result.status, "paid");
    assert.equal(result.credited, true);
    assert.equal(credited, true);
    assert.ok(statements.some((sql) => sql.includes("UPDATE payments SET status='captured'")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
