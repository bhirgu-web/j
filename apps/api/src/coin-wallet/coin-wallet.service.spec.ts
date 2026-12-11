import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { CoinWalletService } from "./coin-wallet.service";

function makeWalletService(initialBalance: number) {
  let balance = initialBalance;
  const transactions = new Map<string, Record<string, unknown>>();
  let transactionCounter = 0;
  let sessionStopped = false;
  const client = {
    async query(sql: string, values: unknown[] = []) {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [], rowCount: 0 };
      if (sql.includes("FROM coin_transactions WHERE idempotency_key")) {
        const row = transactions.get(String(values[0]));
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      if (sql.includes("FROM bookings WHERE id=$1")) {
        return { rows: [{ customer_id: "customer-1", status: "in_progress" }], rowCount: 1 };
      }
      if (sql.includes("FROM consultation_coin_sessions")) {
        return { rows: [{ id: "session-1" }], rowCount: 1 };
      }
      if (sql.startsWith("INSERT INTO consultation_session_events")) return { rows: [], rowCount: 1 };
      if (sql.startsWith("UPDATE consultation_coin_sessions")) {
        if (sql.includes("status=") && sql.includes("ended")) sessionStopped = true;
        return { rows: [], rowCount: 1 };
      }
      if (sql.startsWith("UPDATE bookings SET status='completed'")) return { rows: [], rowCount: 1 };
      if (sql.startsWith("INSERT INTO coin_wallets")) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM coin_wallets WHERE customer_id")) {
        return { rows: [{ id: "wallet-1", customer_id: "customer-1", balance_coins: String(balance), version: "0" }], rowCount: 1 };
      }
      if (sql.startsWith("UPDATE coin_wallets SET balance_coins")) {
        balance = Number(values[0]);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO coin_transactions")) {
        const row = {
          id: `tx-${++transactionCounter}`,
          customer_id: "customer-1",
          booking_id: String(values[4]),
          direction: "debit",
          reason: "consultation_spend",
          amount_coins: String(values[2]),
          balance_after: String(values[3]),
          idempotency_key: String(values[5]),
        };
        transactions.set(String(values[5]), row);
        return { rows: [row], rowCount: 1 };
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
    release() {},
  };
  const database = { getPool: () => ({ connect: async () => client }) } as unknown as DatabaseService;
  return {
    service: new CoinWalletService(database),
    getBalance: () => balance,
    isSessionStopped: () => sessionStopped,
  };
}

test("consultation debit records the resulting balance", async () => {
  const fixture = makeWalletService(100);
  const result = await fixture.service.spendForConsultation({
    customerId: "customer-1", bookingId: "booking-1", amountCoins: 30, idempotencyKey: "consult-1-tick-1", billingPeriodEndAt: new Date("2026-01-01T00:01:00.000Z"),
  });
  assert.equal(result.debitedCoins, 30);
  assert.equal(result.balanceAfter, 70);
  assert.equal(result.duplicate, false);
  assert.equal(result.stopRequired, false);
  assert.equal(fixture.getBalance(), 70);
  assert.equal(fixture.isSessionStopped(), false);
});

test("repeated consultation debit with the same key is not charged twice", async () => {
  const fixture = makeWalletService(100);
  const input = { customerId: "customer-1", bookingId: "booking-1", amountCoins: 30, idempotencyKey: "consult-1-tick-1", billingPeriodEndAt: new Date("2026-01-01T00:01:00.000Z") };
  await fixture.service.spendForConsultation(input);
  const second = await fixture.service.spendForConsultation(input);
  assert.equal(second.balanceAfter, 70);
  assert.equal(second.duplicate, true);
  assert.equal(second.stopRequired, false);
  assert.equal(fixture.getBalance(), 70);
});

test("insufficient balance ends the consultation without allowing a negative balance", async () => {
  const fixture = makeWalletService(5);
  const result = await fixture.service.spendForConsultation({
    customerId: "customer-1", bookingId: "booking-1", amountCoins: 6, idempotencyKey: "consult-1-tick-2", billingPeriodEndAt: new Date("2026-01-01T00:01:00.000Z"),
  });
  assert.equal(result.debitedCoins, 0);
  assert.equal(result.balanceAfter, 5);
  assert.equal(result.stopRequired, true);
  assert.equal(result.stopReason, "balance_exhausted");
  assert.equal(fixture.getBalance(), 5);
  assert.equal(fixture.isSessionStopped(), true);
});

test("spending the exact remaining balance ends the consultation", async () => {
  const fixture = makeWalletService(30);
  const result = await fixture.service.spendForConsultation({
    customerId: "customer-1", bookingId: "booking-1", amountCoins: 30, idempotencyKey: "consult-1-final-tick", billingPeriodEndAt: new Date("2026-01-01T00:01:00.000Z"),
  });
  assert.equal(result.balanceAfter, 0);
  assert.equal(result.stopRequired, true);
  assert.equal(result.stopReason, "balance_exhausted");
  assert.equal(fixture.getBalance(), 0);
  assert.equal(fixture.isSessionStopped(), true);
});
