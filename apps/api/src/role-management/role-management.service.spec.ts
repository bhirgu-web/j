import assert from "node:assert/strict";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import test from "node:test";
import { DatabaseService } from "../database/database.service";
import { RoleManagementService } from "./role-management.service";

const actor = "11111111-1111-4111-8111-111111111111";
const target = "22222222-2222-4222-8222-222222222222";

test("role management prohibits self role changes before opening a transaction", async () => {
  let transactions = 0;
  const database = {
    withTransaction: async () => { transactions += 1; },
  } as unknown as DatabaseService;
  const service = new RoleManagementService(database);
  await assert.rejects(() => service.changeRole(actor, actor, "super_admin", "assign"), ForbiddenException);
  assert.equal(transactions, 0);
});

test("role management refuses to remove the last active Super Admin", async () => {
  const statements: string[] = [];
  const client = {
    query: async (sql: string) => {
      statements.push(sql);
      if (sql.includes("SELECT id FROM roles")) return { rows: [{ id: "role-super" }], rowCount: 1 };
      if (sql.includes("SELECT id, status FROM users")) return { rows: [{ id: target, status: "active" }], rowCount: 1 };
      if (sql.includes("count(*)::int")) return { rows: [{ count: 1 }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
  };
  const database = {
    withTransaction: async <T>(work: (tx: typeof client) => Promise<T>) => work(client),
  } as unknown as DatabaseService;
  const service = new RoleManagementService(database);
  await assert.rejects(
    () => service.changeRole(actor, target, "super_admin", "revoke"),
    (error: unknown) => error instanceof ConflictException && error.message.includes("last active"),
  );
  assert.ok(statements.some((sql) => sql.includes("FOR UPDATE")));
  assert.equal(statements.some((sql) => sql.startsWith("DELETE FROM user_roles")), false);
});

test("role management does not allow direct Pandit assignment", async () => {
  const database = { withTransaction: async () => { throw new Error("must not transact"); } } as unknown as DatabaseService;
  const service = new RoleManagementService(database);
  await assert.rejects(() => service.changeRole(actor, target, "pandit", "assign"), ForbiddenException);
});
