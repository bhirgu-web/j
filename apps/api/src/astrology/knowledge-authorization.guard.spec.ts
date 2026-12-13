import assert from "node:assert/strict";
import test from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { KnowledgeAuthorizationGuard } from "./knowledge-authorization.guard";

function makeContext(request: Record<string, unknown>) {
  return {
    getHandler: () => "handler",
    getClass: () => "controller",
    switchToHttp: () => ({ getRequest: () => request }),
  } as never;
}

test("guard derives actor role from authenticated session and audits allowed action", async () => {
  const events: unknown[] = [];
  const guard = new KnowledgeAuthorizationGuard(
    { getAllAndOverride: () => "catalogue:view" } as never,
    { authenticate: async () => ({ id: "customer-1", roles: ["customer"], session_audience: "customer", must_change_password: false }) } as never,
    { append: async (event: unknown) => { events.push(event); } } as never,
  );
  const request = { headers: { authorization: "Bearer valid", "x-correlation-id": "corr-1" }, params: {}, body: {}, baseUrl: "/api/v1/knowledge", route: { path: "/catalogue" } };
  assert.equal(await guard.canActivate(makeContext(request)), true);
  assert.equal(events.length, 1);
  assert.equal((events[0] as { actorRole: string }).actorRole, "customer");
  assert.equal((events[0] as { targetType: string }).targetType, "catalogue");
  assert.equal((request as { knowledgeActor?: { id: string } }).knowledgeActor?.id, "customer-1");
});

test("guard classifies audit access separately from catalogue and rule targets", async () => {
  const events: unknown[] = [];
  const guard = new KnowledgeAuthorizationGuard(
    { getAllAndOverride: () => "audit:view" } as never,
    { authenticate: async () => ({ id: "admin-1", roles: ["admin"], session_audience: "admin", must_change_password: false }) } as never,
    { append: async (event: unknown) => { events.push(event); } } as never,
  );
  const request = { headers: { authorization: "Bearer admin-token" }, params: {}, body: {}, baseUrl: "/knowledge", route: { path: "/audit" } };
  assert.equal(await guard.canActivate(makeContext(request)), true);
  assert.equal((events[0] as { targetType: string }).targetType, "audit");
});

test("guard derives source target type from the server-side action", async () => {
  const events: unknown[] = [];
  const guard = new KnowledgeAuthorizationGuard(
    { getAllAndOverride: () => "source:view" } as never,
    { authenticate: async () => ({ id: "pandit-1", roles: ["pandit"], session_audience: "pandit", must_change_password: false }) } as never,
    { append: async (event: unknown) => { events.push(event); } } as never,
  );
  const request = { headers: { authorization: "Bearer valid", "x-correlation-id": "" }, params: {}, body: {}, baseUrl: "/knowledge", route: { path: "/sources" } };
  assert.equal(await guard.canActivate(makeContext(request)), true);
  assert.equal((events[0] as { targetType: string }).targetType, "source");
  assert.ok((events[0] as { correlationId: string }).correlationId.length > 0);
});

test("guard audits and rejects a role-forbidden action", async () => {
  const events: unknown[] = [];
  const guard = new KnowledgeAuthorizationGuard(
    { getAllAndOverride: () => "rule:approve" } as never,
    { authenticate: async () => ({ id: "customer-1", roles: ["customer"], session_audience: "customer", must_change_password: false }) } as never,
    { append: async (event: unknown) => { events.push(event); } } as never,
  );
  const request = { headers: { authorization: "Bearer valid" }, params: {}, body: {}, baseUrl: "/knowledge", route: { path: "/rules/:id/approve" } };
  await assert.rejects(() => guard.canActivate(makeContext(request)), ForbiddenException);
  assert.equal(events.length, 1);
  assert.equal((events[0] as { outcome: string }).outcome, "denied");
});

test("admin role cannot approve even when the session is authenticated", async () => {
  const events: unknown[] = [];
  const guard = new KnowledgeAuthorizationGuard(
    { getAllAndOverride: () => "rule:approve" } as never,
    { authenticate: async () => ({ id: "admin-1", roles: ["admin"], session_audience: "admin", must_change_password: false }) } as never,
    { append: async (event: unknown) => { events.push(event); } } as never,
  );
  const request = { headers: { authorization: "Bearer admin-token" }, params: {}, body: {}, baseUrl: "/knowledge", route: { path: "/rules/:id/approve" } };
  await assert.rejects(() => guard.canActivate(makeContext(request)), ForbiddenException);
  assert.equal((events[0] as { actorRole: string }).actorRole, "admin");
  assert.equal((events[0] as { outcome: string }).outcome, "denied");
});

test("super admin can configure profiles and audit target type is profile", async () => {
  const events: unknown[] = [];
  const guard = new KnowledgeAuthorizationGuard(
    { getAllAndOverride: () => "profile:configure" } as never,
    { authenticate: async () => ({ id: "super-1", roles: ["super_admin"], session_audience: "super_admin", must_change_password: false }) } as never,
    { append: async (event: unknown) => { events.push(event); } } as never,
  );
  const request = { headers: { authorization: "Bearer super-token" }, params: {}, body: {}, baseUrl: "/knowledge", route: { path: "/profiles/:id" } };
  assert.equal(await guard.canActivate(makeContext(request)), true);
  assert.equal((events[0] as { actorRole: string }).actorRole, "super_admin");
  assert.equal((events[0] as { targetType: string }).targetType, "profile");
  assert.equal((events[0] as { outcome: string }).outcome, "allowed");
});

test("guard fails closed when action metadata is missing", async () => {
  const guard = new KnowledgeAuthorizationGuard(
    { getAllAndOverride: () => undefined } as never,
    { authenticate: async () => { throw new Error("must not authenticate"); } } as never,
    { append: async () => { throw new Error("must not audit"); } } as never,
  );
  const request = { headers: { authorization: "Bearer token" } };
  await assert.rejects(() => guard.canActivate(makeContext(request)), ForbiddenException);
});


test("guard ignores client-supplied body IDs when recording audit targets", async () => {
  const events: unknown[] = [];
  const guard = new KnowledgeAuthorizationGuard(
    { getAllAndOverride: () => "catalogue:view" } as never,
    { authenticate: async () => ({ id: "customer-1", roles: ["customer"], session_audience: "customer", must_change_password: false }) } as never,
    { append: async (event: unknown) => { events.push(event); } } as never,
  );
  const request = {
    headers: { authorization: "Bearer valid" },
    params: {},
    body: { id: "forged-target-id" },
    baseUrl: "/api/v1/knowledge",
    route: { path: "/catalogue" },
  };
  assert.equal(await guard.canActivate(makeContext(request)), true);
  assert.equal((events[0] as { targetId: string }).targetId, "/api/v1/knowledge/catalogue");
});

test("guard blocks knowledge actions until a temporary password is changed", async () => {
  const events: unknown[] = [];
  const guard = new KnowledgeAuthorizationGuard(
    { getAllAndOverride: () => "catalogue:view" } as never,
    { authenticate: async () => ({ id: "customer-1", roles: ["customer"], session_audience: "customer", must_change_password: true }) } as never,
    { append: async (event: unknown) => { events.push(event); } } as never,
  );
  const request = { headers: { authorization: "Bearer temporary" }, params: {}, body: {}, baseUrl: "/knowledge", route: { path: "/catalogue" } };
  await assert.rejects(() => guard.canActivate(makeContext(request)), ForbiddenException);
  assert.equal(events.length, 0);
});