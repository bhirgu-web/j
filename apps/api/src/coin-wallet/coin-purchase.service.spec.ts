import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { CoinPurchaseService } from "./coin-purchase.service";

const packageId = "11111111-1111-4111-8111-111111111111";
const customerId = "22222222-2222-4222-8222-222222222222";

function fixture() {
  const orders = new Map<string, Record<string, unknown>>();
  let counter = 0;
  const client = {
    async query(sql: string, values: unknown[] = []) {
      if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM coin_purchase_orders WHERE idempotency_key")) {
        const row = orders.get(String(values[0]));
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      if (sql.includes("FROM coin_packages")) {
        return {
          rows: [{ id: packageId, coin_amount: "500", price_paise: "9900", currency: "INR" }],
          rowCount: 1,
        };
      }
      if (sql.includes("INSERT INTO coin_purchase_orders")) {
        const key = String(values[6]);
        if (orders.has(key)) return { rows: [], rowCount: 0 };
        const row = {
          id: `order-${++counter}`, order_number: String(values[0]), customer_id: String(values[1]),
          coin_package_id: String(values[2]), coin_amount: String(values[3]), amount_paise: String(values[4]),
          currency: String(values[5]), status: "pending", created_at: new Date("2026-12-06T00:00:00Z"),
        };
        orders.set(key, row);
        return { rows: [row], rowCount: 1 };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
    release() {},
  };
  const database = {
    getPool: () => ({ connect: async () => client }),
    query: async () => ({ rows: [], rowCount: 0 }),
  } as unknown as DatabaseService;
  return new CoinPurchaseService(database);
}

test("creates a pending coin order using the active package price snapshot", async () => {
  const service = fixture();
  const result = await service.createOrder(customerId, packageId, "wallet-order-001");
  assert.equal(result.coinAmount, 500);
  assert.equal(result.amountPaise, 9900);
  assert.equal(result.amountRupees, 99);
  assert.equal(result.status, "pending");
  assert.equal(result.checkoutAvailable, false);
  assert.equal(result.duplicate, false);
});

test("same idempotency key returns the original purchase order", async () => {
  const service = fixture();
  const first = await service.createOrder(customerId, packageId, "wallet-order-002");
  const second = await service.createOrder(customerId, packageId, "wallet-order-002");
  assert.equal(second.id, first.id);
  assert.equal(second.duplicate, true);
});

test("rejects malformed package IDs and missing idempotency keys", async () => {
  const service = fixture();
  await assert.rejects(
    () => service.createOrder(customerId, "not-a-uuid", "wallet-order-003"),
    /valid coin package ID/,
  );
  await assert.rejects(
    () => service.createOrder(customerId, packageId, ""),
    /Idempotency-Key/,
  );
});
