import assert from "node:assert/strict";
import test from "node:test";
import { Pool } from "pg";

// CI applies all migrations to a disposable PostgreSQL database before tests.
// This verifies migration 0044 installed each independent actor constraint.
test("settlement schema contains all three NOT VALID actor separation constraints", {
  skip: process.env.CI !== "true" || !process.env.DATABASE_URL,
}, async () => {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL!,
    ssl: process.env.DATABASE_SSL === "false" ? false : undefined,
  });
  try {
    const result = await pool.query<{
      conname: string;
      definition: string;
      convalidated: boolean;
    }>(
      `SELECT conname, pg_get_constraintdef(oid) AS definition, convalidated
         FROM pg_constraint
        WHERE conrelid = 'pandit_settlement_batches'::regclass
          AND conname = ANY($1::text[])`,
      [[
        "pandit_settlement_preparer_differs_from_approver",
        "pandit_settlement_preparer_differs_from_payer",
        "pandit_settlement_approver_differs_from_payer",
      ]],
    );
    assert.equal(result.rows.length, 3, "all three actor-pair constraints must exist");
    const byName = new Map(result.rows.map((row) => [row.conname, row]));
    const expected = [
      ["pandit_settlement_preparer_differs_from_approver", "prepared_by", "approved_by"],
      ["pandit_settlement_preparer_differs_from_payer", "prepared_by", "paid_recorded_by"],
      ["pandit_settlement_approver_differs_from_payer", "approved_by", "paid_recorded_by"],
    ] as const;
    for (const [name, left, right] of expected) {
      const row = byName.get(name);
      assert.ok(row, `missing constraint ${name}`);
      assert.match(row.definition, new RegExp(left));
      assert.match(row.definition, new RegExp(right));
      assert.equal(row.convalidated, false, "legacy rows must remain unscanned until audit/remediation");
    }
  } finally {
    await pool.end();
  }
});
