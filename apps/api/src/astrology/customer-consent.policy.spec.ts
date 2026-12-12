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
