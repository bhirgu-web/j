/**
 * Explicit authorization policy for the Phase 1A knowledge catalogue.
 * This is a pure policy layer; API guards must enforce it server-side.
 */
export type AstrologyRole = "customer" | "pandit" | "jyotishi" | "admin" | "super_admin";
export type KnowledgeAction =
  | "catalogue:view"
  | "source:view"
  | "rule:view"
  | "rule:execute"
  | "source:create"
  | "rule:create"
  | "rule:review"
  | "rule:approve"
  | "rule:publish"
  | "profile:configure"
  | "audit:view";

const ROLE_PERMISSIONS: Readonly<Record<AstrologyRole, readonly KnowledgeAction[]>> = Object.freeze({
  customer: ["catalogue:view", "source:view", "rule:view"],
  pandit: ["catalogue:view", "source:view", "rule:view", "rule:execute"],
  jyotishi: ["catalogue:view", "source:view", "rule:view", "rule:execute"],
  admin: ["catalogue:view", "source:view", "rule:view", "rule:execute", "source:create", "rule:create", "rule:review", "audit:view"],
  super_admin: ["catalogue:view", "source:view", "rule:view", "rule:execute", "source:create", "rule:create", "rule:review", "rule:approve", "rule:publish", "profile:configure", "audit:view"],
});

export function hasKnowledgePermission(role: AstrologyRole, action: KnowledgeAction): boolean {
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false;
}

export interface KnowledgeAuditEvent {
  eventId: string;
  occurredAtUtc: string;
  actorId: string;
  actorRole: AstrologyRole;
  action: KnowledgeAction;
  targetType: "catalogue" | "source" | "rule" | "profile" | "audit";
  targetId: string;
  targetVersion?: string;
  outcome: "allowed" | "denied" | "completed" | "rejected";
  reason: string;
  correlationId: string;
}

export class KnowledgeAuthorizationError extends Error {
  constructor(message = "The actor is not authorized for this knowledge action.") {
    super(message);
    this.name = "KnowledgeAuthorizationError";
  }
}

/** Fail closed: caller must supply a valid role and a non-empty reason/context. */
export function authorizeKnowledgeAction(
  role: AstrologyRole,
  action: KnowledgeAction,
): void {
  if (!hasKnowledgePermission(role, action)) throw new KnowledgeAuthorizationError();
}

/** Validates an audit envelope before durable append by the API audit service. */
export function validateKnowledgeAuditEvent(event: KnowledgeAuditEvent): KnowledgeAuditEvent {
  if (!event || typeof event !== "object") throw new TypeError("Audit event is required.");
  for (const [field, value] of Object.entries({
    eventId: event.eventId,
    actorId: event.actorId,
    targetId: event.targetId,
    reason: event.reason,
    correlationId: event.correlationId,
  })) {
    if (typeof value !== "string" || value.trim().length === 0 || value.length > 500) {
      throw new TypeError(`${field} is required.`);
    }
  }
  const instant = new Date(event.occurredAtUtc);
  if (!Number.isFinite(instant.getTime()) || instant.toISOString() !== event.occurredAtUtc) {
    throw new TypeError("Audit timestamp must be canonical UTC.");
  }
  if (!["customer", "pandit", "jyotishi", "admin", "super_admin"].includes(event.actorRole)) {
    throw new TypeError("Audit actor role is invalid.");
  }
  const actions: readonly string[] = ["catalogue:view", "source:view", "rule:view", "rule:execute", "source:create", "rule:create", "rule:review", "rule:approve", "rule:publish", "profile:configure", "audit:view"];
  if (!actions.includes(event.action)) throw new TypeError("Audit action is invalid.");
  if (event.targetVersion !== undefined && (typeof event.targetVersion !== "string" || event.targetVersion.trim().length === 0 || event.targetVersion.length > 100)) throw new TypeError("Audit target version is invalid.");
  if (!["catalogue", "source", "rule", "profile", "audit"].includes(event.targetType)) throw new TypeError("Audit target type is invalid.");
  if (!["allowed", "denied", "completed", "rejected"].includes(event.outcome)) throw new TypeError("Audit outcome is invalid.");
  return event;
}

export type KnowledgeLifecycle = "research_only" | "practitioner_review" | "approved" | "enabled" | "deprecated";

export interface KnowledgeAccessContext {
  /** Resource owner or explicitly assigned practitioner must match the actor. */
  actorId: string;
  resourceOwnerId: string;
  assignedPractitionerIds: readonly string[];
  customerConsent: boolean;
  resourceIsPublic: boolean;
}

/**
 * Resource-level check layered on top of role permission. Catalogue visibility
 * never grants access to private charts or consultations.
 */
export function canAccessCustomerResource(
  role: AstrologyRole,
  context: KnowledgeAccessContext,
): boolean {
  if (!context || !context.actorId || !context.resourceOwnerId) return false;
  if (role === "customer") return context.actorId === context.resourceOwnerId;
  if (role === "pandit" || role === "jyotishi") {
    return context.customerConsent &&
      context.assignedPractitionerIds.includes(context.actorId);
  }
  return role === "admin" || role === "super_admin";
}

/** Execution is denied unless a rule is enabled and the actor has execute permission. */
export function canExecuteKnowledgeRule(
  role: AstrologyRole,
  lifecycle: KnowledgeLifecycle,
  context?: KnowledgeAccessContext,
): boolean {
  if (!hasKnowledgePermission(role, "rule:execute")) return false;
  if (lifecycle !== "enabled") return false;
  if (role === "pandit" || role === "jyotishi") {
    return context !== undefined && canAccessCustomerResource(role, context);
  }
  return role === "admin" || role === "super_admin";
}
