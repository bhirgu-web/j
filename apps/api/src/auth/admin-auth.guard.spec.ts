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


function guardFor(user: Record<string, unknown>, routePath = "/api/v1/admin/finance/earnings") {
  const auth = { authenticate: async () => user };
  const guard = new AdminAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-session" }, baseUrl: "", route: { path: routePath } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  return () => guard.canActivate(context as never);
}

test("Super Admin session can enter ordinary Admin APIs without becoming a staff Admin", async () => {
  assert.equal(await guardFor({ id: "s1", session_audience: "super_admin", roles: ["super_admin"], must_change_password: false })(), true);
});

test("ordinary Admin roles retain Admin API access", async () => {
  for (const role of ["admin", "support", "finance", "reviewer"]) {
    assert.equal(await guardFor({ id: role, session_audience: "admin", roles: [role], must_change_password: false })(), true);
  }
});

test("Admin guard rejects mismatched session audiences and mixed Super Admin roles", async () => {
  const invalid = [
    { id: "x1", session_audience: "admin", roles: ["super_admin"], must_change_password: false },
    { id: "x2", session_audience: "super_admin", roles: ["admin"], must_change_password: false },
    { id: "x3", session_audience: "super_admin", roles: ["super_admin", "admin"], must_change_password: false },
    { id: "x4", session_audience: "admin", roles: ["admin", "super_admin"], must_change_password: false },
    { id: "x5", session_audience: "customer", roles: ["admin"], must_change_password: false }
  ];
  for (const user of invalid) await assert.rejects(guardFor(user)());
});
