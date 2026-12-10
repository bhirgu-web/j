import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { PanditAuthGuard } from "./pandit-auth.guard";

function guardFor(user: Record<string, unknown>) {
  const auth = { authenticate: async () => user };
  const guard = new PanditAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-session" }, baseUrl: "", route: { path: "/api/v1/pandit/application" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  return () => guard.canActivate(context as never);
}

test("Pandit guard accepts only a Pandit-audience session with exactly the Pandit role", async () => {
  assert.equal(await guardFor({ id: "p1", session_audience: "pandit", roles: ["pandit"] })(), true);
});

test("Pandit guard rejects mixed-role sessions even when one role is Pandit", async () => {
  await assert.rejects(guardFor({ id: "u1", session_audience: "pandit", roles: ["pandit", "customer"] })(), ForbiddenException);
});

test("Pandit guard rejects a non-Pandit audience even when the role is Pandit", async () => {
  await assert.rejects(guardFor({ id: "p1", session_audience: "customer", roles: ["pandit"] })(), ForbiddenException);
});

test("Pandit with a temporary password can still log out", async () => {
  const auth = { authenticate: async () => ({ id: "p1", session_audience: "pandit", roles: ["pandit"], must_change_password: true }) };
  const guard = new PanditAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-session" }, baseUrl: "", route: { path: "/api/v1/pandit/auth/logout" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  assert.equal(await guard.canActivate(context as never), true);
});

test("Pandit temporary password does not allow nested routes under an allowed path", async () => {
  const auth = { authenticate: async () => ({ id: "p1", session_audience: "pandit", roles: ["pandit"], must_change_password: true }) };
  const guard = new PanditAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-session" }, baseUrl: "", route: { path: "/api/v1/pandit/auth/me/privileged" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  await assert.rejects(guard.canActivate(context as never), ForbiddenException);
});
