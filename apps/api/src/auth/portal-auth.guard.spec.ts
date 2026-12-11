import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { CustomerAuthGuard } from "./customer-auth.guard";
import { SuperAdminAuthGuard } from "./super-admin-auth.guard";

function contextFor(authorization?: string) {
  const request: Record<string, unknown> = { headers: authorization ? { authorization } : {} };
  return {
    request,
    context: {
      switchToHttp: () => ({ getRequest: () => request }),
    } as never,
  };
}

test("customer guard requires a bearer token", async () => {
  const { context } = contextFor();
  const guard = new CustomerAuthGuard({ authenticate: async () => { throw new Error("must not authenticate"); } } as never);
  await assert.rejects(guard.canActivate(context), UnauthorizedException);
});

test("customer guard rejects non-customer audience and accepts customer session", async () => {
  const { context: wrongContext } = contextFor("Bearer token");
  const wrongAudience = new CustomerAuthGuard({ authenticate: async () => ({ session_audience: "pandit", roles: ["customer"] }) } as never);
  await assert.rejects(wrongAudience.canActivate(wrongContext), ForbiddenException);

  const { context: validContext, request } = contextFor("Bearer token");
  const valid = new CustomerAuthGuard({ authenticate: async () => ({ id: "c-1", session_audience: "customer", roles: ["customer"] }) } as never);
  assert.equal(await valid.canActivate(validContext), true);
  assert.equal((request.customerUser as { id: string }).id, "c-1");
});

test("Super Admin guard requires both super_admin audience and role", async () => {
  const { context: wrongContext } = contextFor("Bearer token");
  const wrongRole = new SuperAdminAuthGuard({ authenticate: async () => ({ session_audience: "super_admin", roles: ["admin"] }) } as never);
  await assert.rejects(wrongRole.canActivate(wrongContext), UnauthorizedException);

  const { context: validContext } = contextFor("Bearer token");
  const valid = new SuperAdminAuthGuard({ authenticate: async () => ({ session_audience: "super_admin", roles: ["super_admin"] }) } as never);
  assert.equal(await valid.canActivate(validContext), true);
});
