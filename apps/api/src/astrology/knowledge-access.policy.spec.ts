import assert from "node:assert/strict";
import test from "node:test";
import {
  authorizeKnowledgeAction,
  hasKnowledgePermission,
  KnowledgeAuthorizationError,
  validateKnowledgeAuditEvent,
} from "./knowledge-access.policy";

test("all five roles can discover the catalogue", () => {
  for (const role of ["customer", "pandit", "jyotishi", "admin", "super_admin"] as const) {
    assert.equal(hasKnowledgePermission(role, "catalogue:view"), true);
  }
});

test("customer can view but cannot execute or modify rules", () => {
  assert.equal(hasKnowledgePermission("customer", "rule:view"), true);
  assert.equal(hasKnowledgePermission("customer", "rule:execute"), false);
  assert.equal(hasKnowledgePermission("customer", "rule:create"), false);
});

test("Pandit and Jyotishi can execute enabled knowledge but cannot approve or publish", () => {
  for (const role of ["pandit", "jyotishi"] as const) {
    assert.equal(hasKnowledgePermission(role, "rule:execute"), true);
    assert.equal(hasKnowledgePermission(role, "rule:approve"), false);
    assert.equal(hasKnowledgePermission(role, "rule:publish"), false);
  }
});

test("admin can create and review but cannot approve or publish", () => {
  assert.equal(hasKnowledgePermission("admin", "rule:create"), true);
  assert.equal(hasKnowledgePermission("admin", "rule:review"), true);
  assert.equal(hasKnowledgePermission("admin", "rule:approve"), false);
  assert.equal(hasKnowledgePermission("admin", "rule:publish"), false);
});

test("only super admin can approve, publish and configure profiles", () => {
  for (const action of ["rule:approve", "rule:publish", "profile:configure"] as const) {
    assert.equal(hasKnowledgePermission("super_admin", action), true);
    assert.equal(hasKnowledgePermission("admin", action), false);
  }
});

test("authorization fails closed", () => {
  assert.throws(() => authorizeKnowledgeAction("customer", "rule:publish"), KnowledgeAuthorizationError);
});

test("audit event requires canonical timestamp and actor/target context", () => {
  const event = {
    eventId: "evt-1",
    occurredAtUtc: "2026-01-01T00:00:00.000Z",
    actorId: "actor-1",
    actorRole: "super_admin" as const,
    action: "rule:approve" as const,
    targetType: "rule" as const,
    targetId: "rule-1",
    targetVersion: "1.0.0",
    outcome: "completed" as const,
    reason: "Reviewed source evidence.",
    correlationId: "request-1",
  };
  assert.equal(validateKnowledgeAuditEvent(event), event);
  assert.throws(() => validateKnowledgeAuditEvent({ ...event, occurredAtUtc: "yesterday" }), /canonical UTC/);
  assert.equal(validateKnowledgeAuditEvent({ ...event, targetType: "catalogue" }), Object.assign({}, event, { targetType: "catalogue" }));
  assert.equal(validateKnowledgeAuditEvent({ ...event, targetType: "audit" }), Object.assign({}, event, { targetType: "audit" }));
});

test("private chart access requires ownership or assigned practitioner plus consent", async () => {
  const { canAccessCustomerResource } = await import("./knowledge-access.policy");
  const context = {
    actorId: "pandit-1",
    resourceOwnerId: "customer-1",
    assignedPractitionerIds: ["pandit-1"],
    customerConsent: true,
    resourceIsPublic: false,
  };
  assert.equal(canAccessCustomerResource("pandit", context), true);
  assert.equal(canAccessCustomerResource("pandit", { ...context, customerConsent: false }), false);
  assert.equal(canAccessCustomerResource("pandit", { ...context, assignedPractitionerIds: [] }), false);
  assert.equal(canAccessCustomerResource("customer", { ...context, actorId: "other-customer" }), false);
});

test("only enabled rules can execute and practitioner needs scoped access", async () => {
  const { canExecuteKnowledgeRule } = await import("./knowledge-access.policy");
  const context = {
    actorId: "jyotishi-1",
    resourceOwnerId: "customer-1",
    assignedPractitionerIds: ["jyotishi-1"],
    customerConsent: true,
    resourceIsPublic: false,
  };
  assert.equal(canExecuteKnowledgeRule("jyotishi", "research_only", context), false);
  assert.equal(canExecuteKnowledgeRule("jyotishi", "approved", context), false);
  assert.equal(canExecuteKnowledgeRule("jyotishi", "enabled", context), true);
  assert.equal(canExecuteKnowledgeRule("jyotishi", "enabled", { ...context, customerConsent: false }), false);
  assert.equal(canExecuteKnowledgeRule("admin", "enabled"), true);
});

test("audit validation rejects unsupported actions and malformed target versions", () => {
  const event = {
    eventId: "evt-2",
    occurredAtUtc: "2026-01-01T00:00:00.000Z",
    actorId: "actor-1",
    actorRole: "super_admin" as const,
    action: "rule:approve" as const,
    targetType: "rule" as const,
    targetId: "rule-1",
    outcome: "completed" as const,
    reason: "Reviewed.",
    correlationId: "request-2",
  };
  assert.throws(() => validateKnowledgeAuditEvent({ ...event, action: "delete:all" as never }), /action is invalid/);
  assert.throws(() => validateKnowledgeAuditEvent({ ...event, targetVersion: "   " }), /target version is invalid/);
});
