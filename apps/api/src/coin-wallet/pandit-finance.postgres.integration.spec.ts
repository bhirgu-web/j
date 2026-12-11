import { strict as assert } from "node:assert";
import { test } from "node:test";
import { Pool } from "pg";
import { DatabaseService } from "../database/database.service";
import { PanditFinanceService } from "./pandit-finance.service";

// GitHub Actions provides a disposable PostgreSQL service. This test uses only a
// session-local temporary table; it never reads or writes staging data.
test("settlement checker audit executes all actor-pair checks against PostgreSQL", {
  skip: process.env.CI !== "true" || !process.env.DATABASE_URL,
}, async () => {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "false" ? false : undefined,
    max: 1,
  });
  const client = await pool.connect();

  try {
    await client.query("CREATE TEMPORARY TABLE pandit_settlement_batches (id uuid PRIMARY KEY, batch_number text NOT NULL, status text NOT NULL, created_at timestamptz NOT NULL, prepared_by uuid, approved_by uuid, paid_recorded_by uuid) ON COMMIT PRESERVE ROWS");
    await client.query(
      "INSERT INTO pandit_settlement_batches (id,batch_number,status,created_at,prepared_by,approved_by,paid_recorded_by) VALUES " +
      "('11111111-1111-4111-8111-111111111111','PAIR-PREPARER-APPROVER','paid','2026-01-01T00:00:00Z','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')," +
      "('22222222-2222-4222-8222-222222222222','PAIR-PREPARER-PAYMENT','paid','2026-01-02T00:00:00Z','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')," +
      "('33333333-3333-4333-8333-333333333333','PAIR-APPROVER-PAYMENT','paid','2026-01-03T00:00:00Z','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')," +
      "('44444444-4444-4444-8444-444444444444','ALL-THREE-PAIRS','paid','2026-01-04T00:00:00Z','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')," +
      "('55555555-5555-4555-8555-555555555555','NO-VIOLATION','paid','2026-01-05T00:00:00Z','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','cccccccc-cccc-4ccc-8ccc-cccccccccccc')",
    );

    const database = {
      query: (sql: string, values: unknown[] = []) => client.query(sql, values),
    } as unknown as DatabaseService;
    const service = new PanditFinanceService(database);
    const report = await service.auditSettlementCheckerSeparation();

    assert.equal(report.duplicateActorCount, 4);
    assert.equal(report.items.length, 4);
    assert.equal(report.itemsTruncated, false);
    const violationsByBatch = new Map(report.items.map((item) => [item.batchNumber, item.violationTypes]));
    assert.deepEqual(violationsByBatch.get("PAIR-PREPARER-APPROVER"), ["preparer_approver"]);
    assert.deepEqual(violationsByBatch.get("PAIR-PREPARER-PAYMENT"), ["preparer_payment_recorder"]);
    assert.deepEqual(violationsByBatch.get("PAIR-APPROVER-PAYMENT"), ["approver_payment_recorder"]);
    assert.deepEqual(violationsByBatch.get("ALL-THREE-PAIRS"), [
      "preparer_approver", "preparer_payment_recorder", "approver_payment_recorder",
    ]);
    assert.equal(violationsByBatch.has("NO-VIOLATION"), false);
  } finally {
    client.release();
    await pool.end();
  }
});
