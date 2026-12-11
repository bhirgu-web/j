import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { CoinPackageAdminService } from "./coin-package-admin.service";

const packageId = "11111111-1111-4111-8111-111111111111";
function fixture() {
  const rows = new Map<string, Record<string, unknown>>();
  const statements: { sql: string; values: unknown[] }[] = [];
  const database = {
    async query(sql: string, values: unknown[] = []) {
      statements.push({ sql, values });
      if (sql.includes("SELECT id,code,display_name")) return { rows: [...rows.values()], rowCount: rows.size };
      if (sql.includes("INSERT INTO coin_packages")) {
        const row = { id: packageId, code: values[0], display_name: values[1], description: values[2], coin_amount: String(values[3]), price_paise: String(values[4]), currency: "INR", is_active: values[5], created_at: new Date(), updated_at: new Date() };
        rows.set(packageId, row);
        return { rows: [row], rowCount: 1 };
      }
      if (sql.includes("UPDATE coin_packages")) {
        const row = rows.get(String(values[values.length - 1]));
        if (!row) return { rows: [], rowCount: 0 };
        const assignments = sql.slice(sql.indexOf("SET ") + 4, sql.indexOf(",updated_by"));
        const columns = assignments.split(",").map((part) => part.split("=")[0]);
        columns.forEach((column, index) => { row[column] = values[index]; });
        row.updated_at = new Date();
        return { rows: [row], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO audit_logs")) return { rows: [], rowCount: 1 };
      throw new Error("Unexpected SQL: " + sql);
    },
  };
  return { service: new CoinPackageAdminService(database as unknown as DatabaseService), statements };
}

test("creates an inactive INR coin package and records an audit event", async () => {
  const { service, statements } = fixture();
  const result = await service.createPackage("admin-1", { code: "starter-100", displayName: "Starter", coinAmount: 100, pricePaise: 9900 });
  assert.equal(result.coinAmount, 100);
  assert.equal(result.pricePaise, 9900);
  assert.equal(result.priceRupees, 99);
  assert.equal(result.isActive, false);
  assert.ok(statements.some((item) => item.sql.includes("coin_package.created")));
});

test("updates only supplied fields and preserves the package code", async () => {
  const { service } = fixture();
  await service.createPackage("admin-1", { code: "starter-100", displayName: "Starter", coinAmount: 100, pricePaise: 9900 });
  const updated = await service.updatePackage("admin-1", packageId, { pricePaise: 12500, isActive: true });
  assert.equal(updated.priceRupees, 125);
  assert.equal(updated.isActive, true);
  assert.equal(updated.code, "starter-100");
});

test("rejects invalid prices, fractional coin amounts and malformed IDs", async () => {
  const { service } = fixture();
  await assert.rejects(() => service.createPackage("admin-1", { code: "starter", displayName: "Starter", coinAmount: 1.5, pricePaise: 100 }), /positive whole number/);
  await assert.rejects(() => service.createPackage("admin-1", { code: "starter", displayName: "Starter", coinAmount: 100, pricePaise: 0 }), /positive INR amount/);
  await assert.rejects(() => service.updatePackage("admin-1", "bad-id", { isActive: true }), /Invalid package ID/);
});
