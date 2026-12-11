import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { AdminPermissionGuard } from "./admin-permission.guard";

function createGuard(options: { permission?: string; allowed?: boolean; user?: Record<string, unknown> } = {}) {
  let queries = 0;
  const reflector = { getAllAndOverride: () => options.permission };
  const database = { query: async () => { queries += 1; return { rows: [{ allowed: options.allowed ?? true }] }; } };
  const guard = new AdminPermissionGuard(reflector as never, database as never);
  const request = { adminUser: options.user ?? { id: "admin-1", must_change_password: false } };
  const context = { getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => request }) };
  return { activate: () => guard.canActivate(context as never), get queries() { return queries; } };
}

test("admin permission guard rejects missing permission metadata without querying database", async () => {
  const guard = createGuard();
  await assert.rejects(guard.activate(), ForbiddenException);
  assert.equal(guard.queries, 0);
});

test("admin permission guard accepts an explicit permission granted to the user role", async () => {
  const guard = createGuard({ permission: "dashboard:read", allowed: true });
  assert.equal(await guard.activate(), true);
  assert.equal(guard.queries, 1);
});

test("admin permission guard rejects a permission not granted to the user role", async () => {
  const guard = createGuard({ permission: "finance:approve", allowed: false });
  await assert.rejects(guard.activate(), ForbiddenException);
});

test("admin permission guard rejects missing and temporary-password administrator sessions", async () => {
  await assert.rejects(createGuard({ permission: "dashboard:read", user: {} }).activate(), ForbiddenException);
  await assert.rejects(createGuard({ permission: "dashboard:read", user: { id: "admin-1", must_change_password: true } }).activate(), ForbiddenException);
});


test("Super Admin can use an ordinary Admin API when its explicit permission is granted", async () => {
  const guard = createGuard({ permission: "finance:read", allowed: true, user: { id: "super-1", must_change_password: false } });
  assert.equal(await guard.activate(), true);
  assert.equal(guard.queries, 1);
});
