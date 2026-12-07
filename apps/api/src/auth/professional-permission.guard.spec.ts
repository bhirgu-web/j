import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { ProfessionalPermissionGuard } from "./professional-permission.guard";

function makeGuard(user: Record<string, unknown> | null, allowed = true, metadata = "kundli:compare") {
  const reflector = { getAllAndOverride: () => metadata };
  const database = { query: async () => ({ rows: [{ allowed }] }) };
  const guard = new ProfessionalPermissionGuard(reflector as never, database as never);
  const request = {
    adminUser: null,
    panditUser: null,
    jyotishiUser: null,
    ...(user?.session_audience === "admin" || user?.session_audience === "super_admin" ? { adminUser: user } : {}),
    ...(user?.session_audience === "pandit" ? { panditUser: user } : {}),
    ...(user?.session_audience === "jyotishi" ? { jyotishiUser: user } : {})
  };
  const context = { getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => request }) };
  return () => guard.canActivate(context as never);
}

test("professional permission guard accepts Pandit, Jyotishi, Admin and Super Admin with a database grant", async () => {
  for (const [id, session_audience] of [["p1","pandit"],["j1","jyotishi"],["a1","admin"],["s1","super_admin"]]) {
    assert.equal(await makeGuard({ id, session_audience, must_change_password: false })(), true);
  }
});

test("professional permission guard rejects missing or unrecognized portal sessions", async () => {
  await assert.rejects(makeGuard(null)(), ForbiddenException);
  await assert.rejects(makeGuard({ id: "c1", session_audience: "customer" })(), ForbiddenException);
});

test("professional permission guard rejects a missing database permission", async () => {
  await assert.rejects(makeGuard({ id: "j1", session_audience: "jyotishi" }, false)(), ForbiddenException);
});

test("professional permission guard blocks temporary-password sessions", async () => {
  await assert.rejects(makeGuard({ id: "j1", session_audience: "jyotishi", must_change_password: true })(), ForbiddenException);
});

test("professional permission guard skips only the permission lookup when route has no permission metadata", async () => {
  const reflector = { getAllAndOverride: () => undefined };
  const database = { query: async () => ({ rows: [{ allowed: false }] }) };
  const guard = new ProfessionalPermissionGuard(reflector as never, database as never);
  const context = { getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => ({}) }) };
  assert.equal(await guard.canActivate(context as never), true);
});
