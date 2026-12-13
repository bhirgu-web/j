import { AstrologyRole } from "./knowledge-access.policy";

export type AstrologyResourceType = "kundli" | "consultation" | "prediction" | "remedy";
export type AstrologyResourceScope = "kundli:read" | "consultation:read" | "prediction:read" | "remedy:read";

export interface CustomerConsentGrant {
  customerId: string;
  practitionerId: string;
  practitionerRole: "pandit" | "jyotishi";
  resourceType: AstrologyResourceType;
  resourceId: string | null;
  scopes: readonly AstrologyResourceScope[];
  status: "granted" | "revoked" | "expired";
  grantedAtUtc: string;
  expiresAtUtc: string | null;
  revokedAtUtc: string | null;
}
export interface PractitionerAssignment {
  customerId: string;
  practitionerId: string;
  practitionerRole: "pandit" | "jyotishi";
  resourceType: AstrologyResourceType;
  resourceId: string | null;
  assignedAtUtc: string;
  endedAtUtc: string | null;
}
export interface CustomerResourceAccessRequest {
  actorId: string;
  actorRole: AstrologyRole;
  customerId: string;
  practitionerRole?: "pandit" | "jyotishi";
  resourceType: AstrologyResourceType;
  resourceId: string;
  requiredScope: AstrologyResourceScope;
  nowUtc: string;
  consent?: CustomerConsentGrant;
  assignment?: PractitionerAssignment;
}

/** Customer owns their own resources; practitioners need matching, current, scoped consent AND effective assignment. */
export function canAccessAstrologyCustomerResource(request: CustomerResourceAccessRequest): boolean {
  if (!request || typeof request !== "object" ||
      typeof request.actorId !== "string" || !request.actorId.trim() ||
      typeof request.customerId !== "string" || !request.customerId.trim() ||
      typeof request.resourceId !== "string" || !request.resourceId.trim()) return false;
  if (!["customer", "pandit", "jyotishi", "admin", "super_admin"].includes(request.actorRole) ||
      !["kundli", "consultation", "prediction", "remedy"].includes(request.resourceType)) return false;
  const expectedScope: Record<AstrologyResourceType, AstrologyResourceScope> = {
    kundli: "kundli:read", consultation: "consultation:read",
    prediction: "prediction:read", remedy: "remedy:read",
  };
  if (request.requiredScope !== expectedScope[request.resourceType]) return false;
  const now = new Date(request.nowUtc);
  if (!Number.isFinite(now.getTime()) || now.toISOString() !== request.nowUtc) return false;
  if (request.actorRole === "customer") return request.actorId === request.customerId;
  if (request.actorRole !== "pandit" && request.actorRole !== "jyotishi") return false;
  if (request.practitionerRole !== request.actorRole) return false;
  const consent = request.consent;
  const assignment = request.assignment;
  if (!consent || !assignment) return false;
  if (consent.customerId !== request.customerId || consent.practitionerId !== request.actorId ||
      consent.practitionerRole !== request.actorRole || consent.resourceType !== request.resourceType ||
      (consent.resourceId !== null && consent.resourceId !== request.resourceId) ||
      consent.status !== "granted" || !Array.isArray(consent.scopes) ||
      consent.scopes.length !== 1 || consent.scopes[0] !== expectedScope[request.resourceType]) return false;
  if (assignment.customerId !== request.customerId || assignment.practitionerId !== request.actorId ||
      assignment.practitionerRole !== request.actorRole || assignment.resourceType !== request.resourceType ||
      (assignment.resourceId !== null && assignment.resourceId !== request.resourceId) ||
      assignment.endedAtUtc !== null) return false;
  const granted = new Date(consent.grantedAtUtc);
  const assigned = new Date(assignment.assignedAtUtc);
  if (!Number.isFinite(granted.getTime()) || granted.toISOString() !== consent.grantedAtUtc ||
      !Number.isFinite(assigned.getTime()) || assigned.toISOString() !== assignment.assignedAtUtc) return false;
  if (consent.expiresAtUtc !== null) {
    const expiry = new Date(consent.expiresAtUtc);
    if (!Number.isFinite(expiry.getTime()) || expiry.toISOString() !== consent.expiresAtUtc || expiry <= now) return false;
  }
  if (consent.revokedAtUtc !== null) return false;
  return granted <= now && assigned <= now;
}
