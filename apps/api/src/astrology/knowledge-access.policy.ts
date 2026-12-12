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
  targetType: "source" | "rule" | "profile";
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
  if (!["source", "rule", "profile"].includes(event.targetType)) throw new TypeError("Audit target type is invalid.");
  if (!["allowed", "denied", "completed", "rejected"].includes(event.outcome)) throw new TypeError("Audit outcome is invalid.");
  return event;
}
