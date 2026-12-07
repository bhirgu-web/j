import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { PanditAuthGuard } from "./pandit-auth.guard";

function guardFor(user: Record<string, unknown>) {
  const auth = { authenticate: async () => user };
  const guard = new PanditAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-session" }, originalUrl: "/api/v1/pandit/application" };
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

test("Professional guard accepts a Jyotishi-audience session with exactly the Jyotishi role", async () => {
  assert.equal(await guardFor({ id: "j1", session_audience: "jyotishi", roles: ["jyotishi"] })(), true);
});

test("Professional guard rejects a Jyotishi role using a Pandit audience", async () => {
  await assert.rejects(guardFor({ id: "j1", session_audience: "pandit", roles: ["jyotishi"] })(), ForbiddenException);
});

test("Professional guard rejects mixed Jyotishi roles", async () => {
  await assert.rejects(guardFor({ id: "j1", session_audience: "jyotishi", roles: ["jyotishi", "customer"] })(), ForbiddenException);
});
