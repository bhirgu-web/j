import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { JyotishiAuthGuard } from "./jyotishi-auth.guard";

function guardFor(user: Record<string, unknown>, authorization = "Bearer test-session") {
  const auth = { authenticate: async () => user };
  const guard = new JyotishiAuthGuard(auth as never);
  const request = { headers: { authorization }, baseUrl: "", route: { path: "/api/v1/jyotishi/auth/me" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  return () => guard.canActivate(context as never);
}

test("Jyotishi guard accepts only a Jyotishi-audience session with exactly the Jyotishi role", async () => {
  assert.equal(await guardFor({ id: "j1", session_audience: "jyotishi", roles: ["jyotishi"] })(), true);
});

test("Jyotishi guard rejects Pandit and customer audiences", async () => {
  await assert.rejects(guardFor({ id: "p1", session_audience: "pandit", roles: ["pandit"] })(), ForbiddenException);
  await assert.rejects(guardFor({ id: "c1", session_audience: "customer", roles: ["jyotishi"] })(), ForbiddenException);
});

test("Jyotishi guard rejects mixed-role sessions", async () => {
  await assert.rejects(guardFor({ id: "j1", session_audience: "jyotishi", roles: ["jyotishi", "customer"] })(), ForbiddenException);
});

test("Jyotishi guard requires a bearer token", async () => {
  await assert.rejects(guardFor({ id: "j1", session_audience: "jyotishi", roles: ["jyotishi"] }, "")(), UnauthorizedException);
});

test("Jyotishi temporary password permits only profile and password-change routes", async () => {
  assert.equal(await guardFor({ id: "j1", session_audience: "jyotishi", roles: ["jyotishi"], must_change_password: true })(), true);
  const auth = { authenticate: async () => ({ id: "j1", session_audience: "jyotishi", roles: ["jyotishi"], must_change_password: true }) };
  const guard = new JyotishiAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-session" }, baseUrl: "", route: { path: "/api/v1/jyotishi/bookings" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  await assert.rejects(guard.canActivate(context as never), ForbiddenException);
});

test("Jyotishi with a temporary password can still log out", async () => {
  const auth = { authenticate: async () => ({ id: "j1", session_audience: "jyotishi", roles: ["jyotishi"], must_change_password: true }) };
  const guard = new JyotishiAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-session" }, baseUrl: "", route: { path: "/api/v1/jyotishi/auth/logout" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  assert.equal(await guard.canActivate(context as never), true);
});

test("Jyotishi temporary password does not allow nested routes under an allowed path", async () => {
  const auth = { authenticate: async () => ({ id: "j1", session_audience: "jyotishi", roles: ["jyotishi"], must_change_password: true }) };
  const guard = new JyotishiAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-session" }, baseUrl: "", route: { path: "/api/v1/jyotishi/auth/me/privileged" } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  await assert.rejects(guard.canActivate(context as never), ForbiddenException);
});
