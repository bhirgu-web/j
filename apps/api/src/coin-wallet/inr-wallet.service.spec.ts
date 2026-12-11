import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { InrWalletService } from "./inr-wallet.service";

const nextBillingPeriodEndAt = new Date("2026-12-07T12:01:00.000Z");
const initialLastBilledAt = new Date(nextBillingPeriodEndAt.getTime() - 60_000);

function makeWalletService(initialBalancePaise: number) {
  let balance = initialBalancePaise;
  const ledger = new Map<string, Record<string, unknown>>();
  const statements: string[] = [];
  let transactionCounter = 0;
  const client = {
    async query(sql: string, values: unknown[] = []) {
      statements.push(sql);
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM bookings WHERE id=$1")) {
        return { rows: [{ customer_id: "customer-1", status: "in_progress" }], rowCount: 1 };
      }
      if (sql.includes("FROM inr_wallet_transactions WHERE idempotency_key=$1")) {
        const row = ledger.get(String(values[0]));
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      if (sql.includes("FROM consultation_coin_sessions")) {
        return { rows: [{ id: "session-1", inr_rate_snapshot: { currency: "INR", pricingMethod: "per_minute", pricePaise: 1000 }, last_billed_at: initialLastBilledAt }], rowCount: 1 };
      }
      if (sql.includes("FROM inr_wallets WHERE customer_id=$1")) {
        return {
          rows: [{ id: "wallet-1", customer_id: "customer-1", balance_paise: String(balance), version: "0" }],
          rowCount: 1,
        };
      }
      if (sql.startsWith("UPDATE consultation_coin_sessions SET last_billed_at")) return { rows: [], rowCount: 1 };
      if (sql.startsWith("UPDATE inr_wallets SET balance_paise")) {
        balance = Number(values[0]);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO inr_wallet_transactions")) {
        const row = {
          id: `inr-tx-${++transactionCounter}`,
          customer_id: "customer-1",
          booking_id: String(values[4]),
          direction: "debit",
          reason: "consultation_minute",
          amount_paise: String(values[2]),
          balance_after_paise: String(values[3]),
          idempotency_key: String(values[5]),
        };
        ledger.set(String(values[5]), row);
        return { rows: [row], rowCount: 1 };
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
    release() {},
  };
  const database = {
    getPool: () => ({ connect: async () => client }),
    query: async () => ({ rows: [], rowCount: 0 }),
  } as unknown as DatabaseService;
  return { service: new InrWalletService(database), getBalance: () => balance, statements };
}

test("per-minute debit deducts exact integer paise", async () => {
  const fixture = makeWalletService(50000);
  const result = await fixture.service.debitConsultationMinute({
    customerId: "customer-1", bookingId: "booking-1", amountPaise: 1000,
    idempotencyKey: "session-1-minute-1", billingPeriodEndAt: nextBillingPeriodEndAt,
  });
  assert.equal(result.debitedPaise, 1000);
  assert.equal(result.balanceAfterPaise, 49000);
  assert.equal(result.balanceAfterRupees, 490);
  assert.equal(result.duplicate, false);
  assert.equal(result.stopRequired, false);
  assert.equal(fixture.getBalance(), 49000);
  assert.ok(fixture.statements.some((sql)=>sql.includes("UPDATE consultation_coin_sessions SET last_billed_at")));
});

test("repeated minute debit with the same key is not charged twice", async () => {
  const fixture = makeWalletService(50000);
  const input = {
    customerId: "customer-1", bookingId: "booking-1", amountPaise: 1000,
    idempotencyKey: "session-1-minute-1", billingPeriodEndAt: nextBillingPeriodEndAt,
  };
  await fixture.service.debitConsultationMinute(input);
  const repeated = await fixture.service.debitConsultationMinute(input);
  assert.equal(repeated.duplicate, true);
  assert.equal(repeated.balanceAfterPaise, 49000);
  assert.equal(fixture.getBalance(), 49000);
});

test("insufficient wallet funds do not create a debit or negative balance", async () => {
  const fixture = makeWalletService(500);
  const result = await fixture.service.debitConsultationMinute({
    customerId: "customer-1", bookingId: "booking-1", amountPaise: 1000,
    idempotencyKey: "session-1-minute-1", billingPeriodEndAt: nextBillingPeriodEndAt,
  });
  assert.equal(result.debitedPaise, 0);
  assert.equal(result.balanceAfterPaise, 500);
  assert.equal(result.stopRequired, true);
  assert.equal(result.stopReason, "balance_exhausted");
  assert.equal(fixture.getBalance(), 500);
});

test("invalid paise amount is rejected before database access", async () => {
  const database = {
    getPool: () => { throw new Error("database should not be accessed"); },
  } as unknown as DatabaseService;
  const service = new InrWalletService(database);
  await assert.rejects(
    service.debitConsultationMinute({
      customerId: "customer-1", bookingId: "booking-1", amountPaise: 0,
      idempotencyKey: "session-1-minute-1", billingPeriodEndAt: nextBillingPeriodEndAt,
    }),
    /positive integer number of paise/,
  );
});

test("successful debit signals stop when the remaining balance cannot fund the next minute", async () => {
  const fixture = makeWalletService(1500);
  const result = await fixture.service.debitConsultationMinute({
    customerId: "customer-1", bookingId: "booking-1", amountPaise: 1000,
    idempotencyKey: "session-1-minute-1", billingPeriodEndAt: nextBillingPeriodEndAt,
  });
  assert.equal(result.debitedPaise, 1000);
  assert.equal(result.balanceAfterPaise, 500);
  assert.equal(result.stopRequired, true);
  assert.equal(result.stopReason, "balance_insufficient_for_next_minute");
  assert.equal(fixture.getBalance(), 500);
});


test("verified late Cashfree capture credits a recharge after reconciliation marked the order failed", async () => {
  const statements: string[] = [];
  const client = {
    async query(sql: string) {
      statements.push(sql);
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM wallet_topup_orders WHERE id=$1")) {
        return { rows: [{ id: "topup-1", customer_id: "customer-1", amount_paise: "5000", currency: "INR", status: "failed" }], rowCount: 1 };
      }
      if (sql.includes("FROM inr_wallet_transactions") && sql.includes("topup_order_id=$1")) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM payments WHERE id=$1")) {
        return { rows: [{ id: "payment-1", customer_id: "customer-1", wallet_topup_order_id: "topup-1", purpose: "wallet_topup", status: "captured", amount_paise: "5000", currency: "INR" }], rowCount: 1 };
      }
      if (sql.includes("FROM payment_attempts")) {
        return { rows: [{ id: "attempt-1", provider: "cashfree", status: "captured", provider_payment_id: "cf-123" }], rowCount: 1 };
      }
      if (sql.startsWith("INSERT INTO inr_wallets")) return { rows: [], rowCount: 1 };
      if (sql.includes("FROM inr_wallets WHERE customer_id=$1")) {
        return { rows: [{ id: "wallet-1", customer_id: "customer-1", balance_paise: "1000", version: "0" }], rowCount: 1 };
      }
      if (sql.startsWith("UPDATE inr_wallets SET balance_paise")) return { rows: [], rowCount: 1 };
      if (sql.includes("INSERT INTO inr_wallet_transactions")) {
        return { rows: [{ id: "tx-1", direction: "credit", reason: "recharge", amount_paise: "5000", balance_after_paise: "6000", idempotency_key: "late-capture-credit" }], rowCount: 1 };
      }
      if (sql.startsWith("UPDATE wallet_topup_orders SET status='paid'")) return { rows: [], rowCount: 1 };
      throw new Error(`Unexpected SQL in late-capture test: ${sql}`);
    },
    release() {},
  };
  const database = { getPool: () => ({ connect: async () => client }) } as unknown as DatabaseService;
  const service = new InrWalletService(database);
  const result = await service.creditCapturedTopup({
    customerId: "customer-1", topupOrderId: "topup-1", paymentId: "payment-1",
    idempotencyKey: "late-capture-credit",
  });
  assert.equal(result.creditedPaise, 5000);
  assert.equal(result.balanceAfterPaise, 6000);
  assert.equal(result.duplicate, false);
  assert.ok(statements.some((sql) => sql.startsWith("UPDATE wallet_topup_orders SET status='paid'")));
});
