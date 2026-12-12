import assert from "node:assert/strict";
import test from "node:test";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { AuthGuard } from "./auth.guard";
import { RolesGuard } from "./roles.guard";
import type { PublicUser } from "./auth.service";

const customer: PublicUser = {
  id: "user-1",
  email: "customer@example.com",
  status: "active",
  emailVerified: true,
  roles: ["customer"],
};
const admin: PublicUser = { ...customer, roles: ["admin"], adminMfaVerifiedAt: new Date().toISOString() };

type GuardRequest = Partial<Request> & { user?: PublicUser };

function context(request: GuardRequest, handler = () => undefined): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => class TestController {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

test("AuthGuard rejects absent session", async () => {
  const auth = { getUserBySession: async () => null };
  const guard = new AuthGuard(auth as never);
  await assert.rejects(() => guard.canActivate(context({ headers: {} })), UnauthorizedException);
});

test("AuthGuard resolves encoded session cookie and attaches database user", async () => {
  let received: string | undefined;
  const auth = {
    getUserBySession: async (token?: string) => {
      received = token;
      return customer;
    },
  };
  const guard = new AuthGuard(auth as never);
  const request: GuardRequest = {
    headers: { cookie: "other=x; kpf_session=abc%2F123" },
  };
  assert.equal(await guard.canActivate(context(request)), true);
  assert.equal(received, "abc/123");
  assert.equal(request.user, customer);
});

test("AuthGuard rejects malformed encoded cookie", async () => {
  const auth = { getUserBySession: async (token?: string) => token ? customer : null };
  const guard = new AuthGuard(auth as never);
  await assert.rejects(
    () => guard.canActivate(context({ headers: { cookie: "kpf_session=%E0%A4%A" } })),
    UnauthorizedException,
  );
});

test("AuthGuard rejects cookie-authenticated mutations without a trusted Origin", async () => {
  const previousOrigin = process.env.WEB_ORIGIN;
  const previousEnv = process.env.NODE_ENV;
  process.env.WEB_ORIGIN = "https://app.example";
  process.env.NODE_ENV = "production";
  let lookedUp = false;
  const auth = { getUserBySession: async () => { lookedUp = true; return customer; } };
  const guard = new AuthGuard(auth as never);
  try {
    await assert.rejects(
      () => guard.canActivate(context({ method: "POST", headers: {} })),
      ForbiddenException,
    );
    assert.equal(lookedUp, false);
  } finally {
    if (previousOrigin === undefined) delete process.env.WEB_ORIGIN;
    else process.env.WEB_ORIGIN = previousOrigin;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});

test("AuthGuard permits mutations from the exact configured Origin", async () => {
  const previousOrigin = process.env.WEB_ORIGIN;
  const previousEnv = process.env.NODE_ENV;
  process.env.WEB_ORIGIN = "https://app.example";
  process.env.NODE_ENV = "production";
  const auth = { getUserBySession: async () => customer };
  const guard = new AuthGuard(auth as never);
  try {
    const request: GuardRequest = {
      method: "POST",
      headers: { origin: "https://app.example", cookie: "kpf_session=token" },
    };
    assert.equal(await guard.canActivate(context(request)), true);
    assert.equal(request.user, customer);
  } finally {
    if (previousOrigin === undefined) delete process.env.WEB_ORIGIN;
    else process.env.WEB_ORIGIN = previousOrigin;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});

test("RolesGuard leaves routes without role metadata unchanged", () => {
  const reflector = { getAllAndOverride: () => undefined };
  assert.equal(new RolesGuard(reflector as unknown as Reflector).canActivate(context({})), true);
});

test("RolesGuard fails closed for an empty role policy", () => {
  const reflector = { getAllAndOverride: () => [] };
  assert.throws(() => new RolesGuard(reflector as unknown as Reflector).canActivate(context({})), ForbiddenException);
});

test("RolesGuard rejects requests without an authenticated user", () => {
  const reflector = { getAllAndOverride: () => ["admin"] };
  assert.throws(() => new RolesGuard(reflector as unknown as Reflector).canActivate(context({})), UnauthorizedException);
});

test("RolesGuard rejects customer access to admin route", () => {
  const reflector = { getAllAndOverride: () => ["admin", "super_admin"] };
  const request: GuardRequest = { user: customer };
  assert.throws(() => new RolesGuard(reflector as unknown as Reflector).canActivate(context(request)), ForbiddenException);
});

test("RolesGuard denies an administrator without recent MFA", () => {
  const reflector = { getAllAndOverride: () => ["admin", "super_admin"] };
  const request: GuardRequest = { user: { ...admin, adminMfaVerifiedAt: null } };
  assert.throws(
    () => new RolesGuard(reflector as unknown as Reflector).canActivate(context(request)),
    ForbiddenException,
  );
});

test("RolesGuard permits an administrator with recent MFA", () => {
  const reflector = { getAllAndOverride: () => ["admin", "super_admin"] };
  assert.equal(new RolesGuard(reflector as unknown as Reflector).canActivate(context({ user: admin })), true);
});

test("RolesGuard permits reviewer-only access without administrator MFA", () => {
  const reflector = { getAllAndOverride: () => ["reviewer", "admin", "super_admin"] };
  const reviewer = { ...customer, roles: ["reviewer"] };
  assert.equal(new RolesGuard(reflector as unknown as Reflector).canActivate(context({ user: reviewer })), true);
});

test("RolesGuard accepts any one role from the route policy", () => {
  const reflector = { getAllAndOverride: () => ["pandit", "admin", "super_admin"] };
  assert.equal(new RolesGuard(reflector as unknown as Reflector).canActivate(context({ user: admin })), true);
});
