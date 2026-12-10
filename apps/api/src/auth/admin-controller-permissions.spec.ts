import "reflect-metadata";
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { AdminAuthGuard } from "./admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "./admin-permission.guard";
import { SuperAdminAuthGuard } from "./super-admin-auth.guard";
import { SuperAdminGuard } from "./super-admin.guard";
import { ExceptionalRefundReviewController } from "../refund-review/exceptional-refund-review.controller";
import { AdminPanditsController } from "../pandits/pandit.controller";

function guards(target: object, method: string) {
  const handler = (target as Record<string, unknown>)[method] as object;
  return Reflect.getMetadata("__guards__", handler) as unknown[] | undefined;
}

function permission(target: object, method: string) {
  const handler = (target as Record<string, unknown>)[method] as object;
  return Reflect.getMetadata(ADMIN_PERMISSION_KEY, handler);
}

test("exceptional refund Admin queue and escalation require the dedicated permission", () => {
  for (const method of ["adminQueue", "escalate"]) {
    assert.equal(permission(ExceptionalRefundReviewController.prototype, method), "refund_review:manage");
    assert.deepEqual(guards(ExceptionalRefundReviewController.prototype, method), [AdminAuthGuard, AdminPermissionGuard]);
  }
});

test("exceptional refund decisions, execution and reconciliation remain Super Admin only", () => {
  for (const method of ["list", "decide", "execute", "reconcile"]) {
    assert.deepEqual(guards(ExceptionalRefundReviewController.prototype, method), [SuperAdminAuthGuard, SuperAdminGuard]);
    assert.equal(permission(ExceptionalRefundReviewController.prototype, method), undefined);
  }
});

test("Admin Pandit routes inherit Admin authentication and permission guards", () => {
  assert.deepEqual(
    Reflect.getMetadata("__guards__", AdminPanditsController),
    [AdminAuthGuard, AdminPermissionGuard],
  );
});

test("private Pandit document download has a separate read permission", () => {
  assert.equal(permission(AdminPanditsController.prototype, "downloadDocument"), "pandit_documents:read");
  assert.equal(permission(AdminPanditsController.prototype, "list"), "pandits:manage");
  assert.equal(permission(AdminPanditsController.prototype, "get"), "pandits:manage");
  assert.equal(permission(AdminPanditsController.prototype, "transition"), "pandits:manage");
  assert.equal(permission(AdminPanditsController.prototype, "reviewDocument"), "pandits:manage");
});
