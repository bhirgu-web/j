import { strict as assert } from "node:assert";
import { test } from "node:test";
import { UnauthorizedException, ForbiddenException } from "@nestjs/common";
import { CustomerAuthGuard } from "./customer-auth.guard";

function context(authorization?: string) {
  const request: { headers: { authorization?: string }; customerUser?: unknown } = { headers: { authorization } };
  return {
    request,
    execution: {
      switchToHttp: () => ({ getRequest: () => request }),
    } as never,
  };
}

test("rejects requests without a bearer customer session", async () => {
  const guard = new CustomerAuthGuard({ authenticate: async () => { throw new Error("must not authenticate"); } } as never);
  const ctx = context();
  await assert.rejects(() => guard.canActivate(ctx.execution), UnauthorizedException);
});

test("rejects a valid token issued for a non-customer audience", async () => {
  const guard = new CustomerAuthGuard({
    authenticate: async () => ({ id: "user-1", roles: ["customer"], session_audience: "admin" }),
  } as never);
  const ctx = context("Bearer token");
  await assert.rejects(() => guard.canActivate(ctx.execution), ForbiddenException);
  assert.equal(ctx.request.customerUser, undefined);
});

test("rejects a customer-audience token without customer role", async () => {
  const guard = new CustomerAuthGuard({
    authenticate: async () => ({ id: "user-1", roles: ["pandit"], session_audience: "customer" }),
  } as never);
  const ctx = context("Bearer token");
  await assert.rejects(() => guard.canActivate(ctx.execution), ForbiddenException);
  assert.equal(ctx.request.customerUser, undefined);
});

test("rejects mixed-role customer sessions", async () => {
  const guard = new CustomerAuthGuard({
    authenticate: async () => ({ id: "user-1", roles: ["customer", "support"], session_audience: "customer" }),
  } as never);
  const ctx = context("Bearer token");
  await assert.rejects(() => guard.canActivate(ctx.execution), ForbiddenException);
  assert.equal(ctx.request.customerUser, undefined);
});

test("attaches the authenticated customer identity to the request", async () => {
  const user = { id: "customer-123", roles: ["customer"], session_audience: "customer" };
  const guard = new CustomerAuthGuard({ authenticate: async (token: string) => {
    assert.equal(token, "token");
    return user;
  } } as never);
  const ctx = context("Bearer token");
  assert.equal(await guard.canActivate(ctx.execution), true);
  assert.equal(ctx.request.customerUser, user);
});
