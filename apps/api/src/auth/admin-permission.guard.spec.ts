import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "./admin-permission.guard";

function setup(options: {
  permission?: string;
  user?: { id: string; must_change_password?: boolean };
  allowed?: boolean;
} = {}) {
  const permission = options.permission ?? "finance:read";
  const user = options.user ?? { id: "admin-1", must_change_password: false };
  const calls: unknown[][] = [];
  const reflector = {
    getAllAndOverride: (key: string) => key === ADMIN_PERMISSION_KEY ? permission : undefined,
  };
  const database = {
    query: async (_sql: string, values: unknown[]) => {
      calls.push(values);
      return { rows: [{ allowed: options.allowed ?? true }] };
    },
  };
  const guard = new AdminPermissionGuard(reflector as never, database as never);
  const request = { adminUser: user };
  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => request }),
  };
  return { guard, context, calls };
}

test("Super Admin may use an ordinary Admin API when its database role has the requested permission", async () => {
  const { guard, context, calls } = setup({
    user: { id: "super-1", must_change_password: false },
    permission: "finance:approve",
    allowed: true,
  });
  assert.equal(await guard.canActivate(context as never), true);
  assert.deepEqual(calls, [["super-1", "finance:approve"]]);
});

test("ordinary Admin is denied approval when its role lacks finance:approve", async () => {
  const { guard, context } = setup({
    user: { id: "admin-1", must_change_password: false },
    permission: "finance:approve",
    allowed: false,
  });
  await assert.rejects(() => guard.canActivate(context as never), (error) => error instanceof ForbiddenException);
});

test("ordinary Admin can prepare settlements when finance:prepare is granted", async () => {
  const { guard, context } = setup({
    user: { id: "admin-1", must_change_password: false },
    permission: "finance:prepare",
    allowed: true,
  });
  assert.equal(await guard.canActivate(context as never), true);
});

test("temporary-password sessions cannot use permission-protected finance APIs", async () => {
  const { guard, context, calls } = setup({
    user: { id: "super-1", must_change_password: true },
    permission: "finance:record_payment",
    allowed: true,
  });
  await assert.rejects(() => guard.canActivate(context as never), (error) => error instanceof ForbiddenException);
  assert.equal(calls.length, 0);
});

test("missing administrator identity is denied even when a permission exists", async () => {
  const { guard, context, calls } = setup({ allowed: true });
  (context as unknown as { switchToHttp: () => { getRequest: () => { adminUser?: unknown } } })
    .switchToHttp().getRequest().adminUser = undefined;
  await assert.rejects(() => guard.canActivate(context as never), (error) => error instanceof ForbiddenException);
  assert.equal(calls.length, 0);
});
