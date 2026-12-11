import { strict as assert } from "node:assert";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { ConflictException } from "@nestjs/common";
import { InrWalletCheckoutService } from "./inr-wallet-checkout.service";

const payment = {
  id: "payment-1", customer_id: "customer-1", wallet_topup_order_id: "topup-1",
  purpose: "wallet_topup", status: "pending", amount_paise: "1234", currency: "INR",
};
const attempt = { id: "attempt-1", payment_id: "payment-1" };

function setup(options: { amount?: number; orderId?: string; failCreditOnce?: boolean } = {}) {
  const events = new Map<string, { id: string; processing_status: string; payload_sha256: string }>();
  const statements: string[] = [];
  let paymentStatus = "pending";
  let attemptStatus = "pending";
  let topupStatus = "pending";
  let creditCalls = 0;
  let failCredit = Boolean(options.failCreditOnce);
  const client = {
    async query(sql: string) {
      statements.push(sql);
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
      if (sql.includes("SELECT id FROM payment_attempts WHERE id=$1 FOR UPDATE")) return { rows: [{ id: attempt.id }] };
      if (sql.includes("SELECT status FROM payments WHERE id=$1 FOR UPDATE")) return { rows: [{ status: paymentStatus }] };
      if (sql.includes("UPDATE payment_attempts SET status='captured'")) { attemptStatus = "captured"; return { rows: [] }; }
      if (sql.includes("UPDATE payments SET status='captured'")) { paymentStatus = "captured"; return { rows: [] }; }
      return { rows: [] };
    },
    release() {},
  };
  const db = {
    async query(sql: string, values: unknown[] = []) {
      statements.push(sql);
      if (sql.includes("INSERT INTO payment_webhook_events")) {
        const id = String(values[0]), hash = String(values[1]);
        if (events.has(id)) return { rows: [] };
        const row = { id: "event-" + id, processing_status: "pending", payload_sha256: hash };
        events.set(id, row);
        return { rows: [row] };
      }
      if (sql.includes("SELECT id,processing_status,payload_sha256 FROM payment_webhook_events")) {
        const row = events.get(String(values[0]));
        return { rows: row ? [row] : [] };
      }
      if (sql.includes("SELECT id,payment_id FROM payment_attempts")) {
        if (options.orderId && values[0] !== options.orderId) return { rows: [] };
        return { rows: [attempt] };
      }
      if (sql.includes("FROM payments WHERE id=$1")) return { rows: [{ ...payment, status: paymentStatus }] };
      if (sql.includes("UPDATE payment_attempts SET status='failed'")) { attemptStatus = "failed"; return { rows: [] }; }
      if (sql.includes("UPDATE payments SET status='failed'")) { paymentStatus = "failed"; return { rows: [] }; }
      if (sql.includes("UPDATE wallet_topup_orders SET status='failed'")) { topupStatus = "failed"; return { rows: [] }; }
      if (sql.includes("UPDATE payment_webhook_events SET processing_status='processed'")) {
        const row = [...events.values()].find(x => x.id === values[0]);
        if (row) row.processing_status = "processed";
        return { rows: [] };
      }
      return { rows: [] };
    },
    getPool() { return { connect: async () => client }; },
  };
  const wallet = {
    async creditCapturedTopup() {
      creditCalls++;
      if (failCredit) { failCredit = false; throw new Error("temporary ledger outage"); }
      return { duplicate: creditCalls > 1, balanceAfterPaise: 1234 };
    },
  };
  const service = new InrWalletCheckoutService(db as never, wallet as never);
  process.env.CASHFREE_CLIENT_ID = "test-client";
  process.env.CASHFREE_CLIENT_SECRET = "test-secret";
  process.env.CASHFREE_WEBHOOK_SECRET = "test-webhook-secret";
  process.env.CASHFREE_ENVIRONMENT = "sandbox";
  process.env.CASHFREE_API_VERSION = "2025-01-01";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify([{
    cf_payment_id: "cf-pay-1", payment_status: "SUCCESS",
    payment_amount: options.amount ?? 12.34, payment_currency: "INR",
  }]), { status: 200, headers: { "Content-Type": "application/json" } });
  function input(status: string, cfPaymentId = "cf-pay-1") {
    const rawBody = Buffer.from(JSON.stringify({ data: { order: { order_id: "provider-order-1" },
      payment: { cf_payment_id: cfPaymentId, payment_status: status } } }));
    const timestamp = "1796515200";
    const signature = createHmac("sha256", process.env.CASHFREE_WEBHOOK_SECRET!)
      .update(timestamp + rawBody.toString("utf8")).digest("base64");
    return { rawBody, timestamp, signature };
  }
  return {
    service, input, statements, events,
    get state() { return { paymentStatus, attemptStatus, topupStatus, creditCalls }; },
    restore() { globalThis.fetch = originalFetch; },
  };
}

test("Cashfree FAILED followed by verified SUCCESS credits the INR top-up", async () => {
  const ctx = setup();
  try {
    await ctx.service.handleWebhook(ctx.input("FAILED"));
    assert.equal(ctx.state.topupStatus, "failed");
    const result = await ctx.service.handleWebhook(ctx.input("SUCCESS"));
    assert.equal(result.credited, true);
    assert.equal(ctx.state.paymentStatus, "captured");
    assert.equal(ctx.state.attemptStatus, "captured");
    assert.equal(ctx.state.creditCalls, 1);
  } finally { ctx.restore(); }
});

test("duplicate processed SUCCESS webhook does not credit the wallet twice", async () => {
  const ctx = setup();
  try {
    const event = ctx.input("SUCCESS");
    await ctx.service.handleWebhook(event);
    const duplicate = await ctx.service.handleWebhook(event);
    assert.equal(duplicate.duplicate, true);
    assert.equal(ctx.state.creditCalls, 1);
  } finally { ctx.restore(); }
});

test("wallet credit failure leaves webhook retryable and retry completes credit", async () => {
  const ctx = setup({ failCreditOnce: true });
  try {
    await assert.rejects(ctx.service.handleWebhook(ctx.input("SUCCESS")), /temporary ledger outage/);
    assert.equal(ctx.state.paymentStatus, "captured");
    const retry = await ctx.service.handleWebhook(ctx.input("SUCCESS"));
    assert.equal(retry.credited, true);
    assert.equal(ctx.state.creditCalls, 2);
    assert.equal([...ctx.events.values()][0].processing_status, "processed");
  } finally { ctx.restore(); }
});

test("Cashfree amount mismatch is rejected without wallet credit", async () => {
  const ctx = setup({ amount: 12.35 });
  try {
    await assert.rejects(ctx.service.handleWebhook(ctx.input("SUCCESS")), (error: unknown) =>
      error instanceof ConflictException && /does not match/.test(error.message));
    assert.equal(ctx.state.creditCalls, 0);
  } finally { ctx.restore(); }
});

test("unknown Cashfree provider order is rejected", async () => {
  const ctx = setup({ orderId: "different-order" });
  try {
    await assert.rejects(ctx.service.handleWebhook(ctx.input("SUCCESS")), (error: unknown) =>
      error instanceof ConflictException && /not associated/.test(error.message));
    assert.equal(ctx.state.creditCalls, 0);
  } finally { ctx.restore(); }
});
