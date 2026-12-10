import { strict as assert } from "node:assert";
import { test } from "node:test";
import { AdminAuthGuard } from "./admin-auth.guard";

test("Admin with a temporary password can still log out", async () => {
  const auth = { authenticate: async () => ({ id: "a1", session_audience: "admin", roles: ["admin"], must_change_password: true }) };
  const guard = new AdminAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-session" }, baseUrl: "", route: { path: "/api/v1/admin/auth/logout" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  assert.equal(await guard.canActivate(context as never), true);
});

test("Admin temporary password does not allow nested routes under an allowed path", async () => {
  const auth = { authenticate: async () => ({ id: "a1", session_audience: "admin", roles: ["admin"], must_change_password: true }) };
  const guard = new AdminAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-session" }, baseUrl: "", route: { path: "/api/v1/admin/auth/me/privileged" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  await assert.rejects(guard.canActivate(context as never));
});
