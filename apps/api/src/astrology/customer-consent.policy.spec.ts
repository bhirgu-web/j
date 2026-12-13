import assert from "node:assert/strict";
import test from "node:test";
import { canAccessAstrologyCustomerResource, CustomerConsentGrant, PractitionerAssignment } from "./customer-consent.policy";

const consent: CustomerConsentGrant = {
  customerId: "cust-1", practitionerId: "pandit-1", practitionerRole: "pandit",
  resourceType: "kundli", resourceId: "chart-1", scopes: ["kundli:read"],
  status: "granted", grantedAtUtc: "2026-12-01T00:00:00.000Z",
  expiresAtUtc: "2027-01-01T00:00:00.000Z", revokedAtUtc: null,
};
const assignment: PractitionerAssignment = {
  customerId: "cust-1", practitionerId: "pandit-1", practitionerRole: "pandit",
  resourceType: "kundli", resourceId: "chart-1", assignedAtUtc: "2026-12-01T00:00:00.000Z", endedAtUtc: null,
};
const base = {
  actorId: "pandit-1", actorRole: "pandit" as const, customerId: "cust-1",
  practitionerRole: "pandit" as const, resourceType: "kundli" as const,
  resourceId: "chart-1", requiredScope: "kundli:read" as const,
  nowUtc: "2026-12-12T10:00:00.000Z", consent, assignment,
};

test("allows matching practitioner only with active scoped consent and assignment", () => {
  assert.equal(canAccessAstrologyCustomerResource(base), true);
});
test("customer can access only their own resource", () => {
  assert.equal(canAccessAstrologyCustomerResource({ ...base, actorRole: "customer", actorId: "cust-1" }), true);
  assert.equal(canAccessAstrologyCustomerResource({ ...base, actorRole: "customer", actorId: "cust-2" }), false);
});
test("denies absent consent or assignment", () => {
  assert.equal(canAccessAstrologyCustomerResource({ ...base, consent: undefined }), false);
  assert.equal(canAccessAstrologyCustomerResource({ ...base, assignment: undefined }), false);
});
test("denies revoked, expired, future, wrong-resource and insufficient-scope consent", () => {
  assert.equal(canAccessAstrologyCustomerResource({ ...base, consent: { ...consent, status: "revoked", revokedAtUtc: "2026-12-10T00:00:00.000Z" } }), false);
  assert.equal(canAccessAstrologyCustomerResource({ ...base, consent: { ...consent, expiresAtUtc: "2026-12-11T00:00:00.000Z" } }), false);
  assert.equal(canAccessAstrologyCustomerResource({ ...base, consent: { ...consent, grantedAtUtc: "2026-12-13T00:00:00.000Z" } }), false);
  assert.equal(canAccessAstrologyCustomerResource({ ...base, consent: { ...consent, resourceId: "other-chart" } }), false);
  assert.equal(canAccessAstrologyCustomerResource({ ...base, consent: { ...consent, scopes: ["consultation:read"] } }), false);
});
test("denies ended assignment and cross-role access", () => {
  assert.equal(canAccessAstrologyCustomerResource({ ...base, assignment: { ...assignment, endedAtUtc: "2026-12-11T00:00:00.000Z" } }), false);
  assert.equal(canAccessAstrologyCustomerResource({ ...base, actorRole: "jyotishi" }), false);
});
test("administrative roles do not bypass this practitioner consent policy", () => {
  assert.equal(canAccessAstrologyCustomerResource({ ...base, actorRole: "admin" }), false);
  assert.equal(canAccessAstrologyCustomerResource({ ...base, actorRole: "super_admin" }), false);
});

test("rejects a permission scope that does not belong to the requested resource type", () => {
  assert.equal(canAccessAstrologyCustomerResource({ ...base, requiredScope: "prediction:read" }), false);
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, actorRole: "customer", actorId: "cust-1", requiredScope: "remedy:read",
  }), false);
});

test("denies access before the assignment effective timestamp", () => {
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, assignment: { ...assignment, assignedAtUtc: "2026-12-13T00:00:00.000Z" },
  }), false);
});
test("denies malformed assignment timestamps", () => {
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, assignment: { ...assignment, assignedAtUtc: "not-a-date" },
  }), false);
});


test("resource-type assignment plus resource-specific consent grants only that resource", () => {
  const broadAssignment = { ...assignment, resourceId: null };
  assert.equal(canAccessAstrologyCustomerResource({ ...base, assignment: broadAssignment }), true);
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, assignment: broadAssignment, resourceId: "another-chart",
  }), false);
});

test("resource-specific assignment plus resource-type consent grants only that resource", () => {
  const broadConsent = { ...consent, resourceId: null };
  assert.equal(canAccessAstrologyCustomerResource({ ...base, consent: broadConsent }), true);
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, consent: broadConsent, resourceId: "another-chart",
  }), false);
});

test("broad assignment and broad consent are limited to the explicitly granted resource type", () => {
  const broadAssignment = { ...assignment, resourceId: null };
  const broadConsent = { ...consent, resourceId: null };
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, assignment: broadAssignment, consent: broadConsent,
  }), true);
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, assignment: broadAssignment, consent: broadConsent,
    resourceType: "prediction", requiredScope: "prediction:read",
  }), false);
});


test("fails closed for unsupported runtime roles and resource types", () => {
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, actorRole: "unknown" as any,
  }), false);
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, resourceType: "unknown" as any, requiredScope: undefined as any,
    actorRole: "customer", actorId: "cust-1",
  }), false);
});

test("rejects blank runtime actor, customer and resource identifiers", () => {
  assert.equal(canAccessAstrologyCustomerResource({ ...base, actorId: "   " }), false);
  assert.equal(canAccessAstrologyCustomerResource({ ...base, customerId: "" }), false);
  assert.equal(canAccessAstrologyCustomerResource({ ...base, resourceId: " " }), false);
});

test("fails closed when a runtime consent object contains multiple scopes", () => {
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, consent: { ...consent, scopes: ["kundli:read", "prediction:read"] as any },
  }), false);
  assert.equal(canAccessAstrologyCustomerResource({
    ...base, consent: { ...consent, scopes: null as any },
  }), false);
});
