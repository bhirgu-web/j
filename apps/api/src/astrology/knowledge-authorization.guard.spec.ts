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
  assert.equal((events[0] as { targetType: string }).targetType, "rule");
  assert.equal((request as { knowledgeActor?: { id: string } }).knowledgeActor?.id, "customer-1");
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
