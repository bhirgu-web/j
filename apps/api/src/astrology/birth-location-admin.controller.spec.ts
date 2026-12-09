import { strict as assert } from "node:assert";
import { test } from "node:test";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { BirthLocationAdminController } from "./birth-location-admin.controller";

test("all birth-location review routes require authenticated admin and permission guards", () => {
  const guards = Reflect.getMetadata("__guards__", BirthLocationAdminController) as unknown[];
  assert.ok(Array.isArray(guards));
  assert.ok(guards.includes(AdminAuthGuard));
  assert.ok(guards.includes(AdminPermissionGuard));
});

test("pending queue and submission use separate least-privilege permissions", () => {
  const prototype = BirthLocationAdminController.prototype;
  assert.equal(Reflect.getMetadata(ADMIN_PERMISSION_KEY, prototype.listPending), "locations:verify");
  assert.equal(Reflect.getMetadata(ADMIN_PERMISSION_KEY, prototype.submit), "locations:submit");
  assert.equal(Reflect.getMetadata(ADMIN_PERMISSION_KEY, prototype.verify), "locations:verify");
});

test("verification route permission cannot be inherited from an unprotected default", () => {
  const prototype = BirthLocationAdminController.prototype;
  for (const handler of [prototype.listPending, prototype.submit, prototype.verify]) {
    assert.equal(typeof handler, "function");
    assert.ok(Reflect.getMetadata(ADMIN_PERMISSION_KEY, handler));
  }
});
