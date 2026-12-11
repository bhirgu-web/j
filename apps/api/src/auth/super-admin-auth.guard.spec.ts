import "reflect-metadata";
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import { SuperAdminAuthGuard } from "./super-admin-auth.guard";

function context(request: Record<string, unknown>) {
  return { switchToHttp: () => ({ getRequest: () => request }) } as never;
}

test("rejects a Super Admin session that also has another role", async () => {
  const auth = { authenticate: async () => ({
    id: "user-1", roles: ["super_admin", "admin"], session_audience: "super_admin",
  }) };
  const guard = new SuperAdminAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-token" } };
  await assert.rejects(() => guard.canActivate(context(request)), UnauthorizedException);
});

test("accepts an exclusive Super Admin role for the Super Admin audience", async () => {
  const auth = { authenticate: async () => ({
    id: "user-1", roles: ["super_admin"], session_audience: "super_admin",
  }) };
  const guard = new SuperAdminAuthGuard(auth as never);
  const request = { headers: { authorization: "Bearer test-token" } };
  assert.equal(await guard.canActivate(context(request)), true);
});
