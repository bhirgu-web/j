import { strict as assert } from "node:assert";
import { test } from "node:test";
import { SuperAdminGuard } from "./super-admin.guard";

test("Super Admin with a temporary password can still log out", () => {
  const guard = new SuperAdminGuard();
  const request = { adminUser: { roles: ["super_admin"], must_change_password: true }, baseUrl: "", route: { path: "/api/v1/super-admin/auth/logout" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  assert.equal(guard.canActivate(context as never), true);
});

test("Super Admin temporary password does not allow nested routes under an allowed path", () => {
  const guard = new SuperAdminGuard();
  const request = { adminUser: { roles: ["super_admin"], must_change_password: true }, baseUrl: "", route: { path: "/api/v1/super-admin/auth/me/privileged" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  assert.throws(() => guard.canActivate(context as never));
});
