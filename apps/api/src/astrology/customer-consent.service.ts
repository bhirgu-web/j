import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PoolClient } from "pg";
import { DatabaseService } from "../database/database.service";
import { AstrologyResourceScope, AstrologyResourceType } from "./customer-consent.policy";
import { AstrologyRole } from "./knowledge-access.policy";

type PractitionerRole = "pandit" | "jyotishi";
type Actor = { id: string; role: AstrologyRole };
type AuditAction = "consent_granted" | "consent_revoked" | "assignment_created" | "assignment_ended" | "access_allowed" | "access_denied";
const SCOPE_BY_RESOURCE: Record<AstrologyResourceType, AstrologyResourceScope> = {
  kundli: "kundli:read", consultation: "consultation:read",
  prediction: "prediction:read", remedy: "remedy:read",
};
const iso = (date: Date) => date.toISOString();

const RESOURCE_TYPES = new Set<AstrologyResourceType>(["kundli", "consultation", "prediction", "remedy"]);
const PRACTITIONER_ROLES = new Set<PractitionerRole>(["pandit", "jyotishi"]);
function requiredText(value: unknown, field: string, max = 500): string {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new ForbiddenException(`${field} must be a non-empty string of at most ${max} characters.`);
  return value.trim();
}
function optionalResourceId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  return requiredText(value, "resourceId");
}
function optionalCorrelationId(value: unknown): string {
  if (value === undefined || value === null) return randomUUID();
  return requiredText(value, "correlationId", 128);
}
function validateResource(resourceType: unknown, practitionerRole: unknown): asserts resourceType is AstrologyResourceType {
  if (!RESOURCE_TYPES.has(resourceType as AstrologyResourceType) ||
      !PRACTITIONER_ROLES.has(practitionerRole as PractitionerRole))
    throw new ForbiddenException("A supported resource type and practitioner role are required.");
}

@Injectable()
export class CustomerConsentService {
  constructor(private readonly database: DatabaseService) {}

  private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      // Preserve the original operation error if rollback itself also fails.
      try { await client.query("ROLLBACK"); } catch { /* original error remains authoritative */ }
      throw error;
    } finally {
      client.release();
    }
  }

  private async assertActiveCustomer(client: PoolClient, customerId: string): Promise<void> {
    const result = await client.query(
      `SELECT 1 FROM users WHERE id::text = $1 AND status = 'active' LIMIT 1`,
      [customerId],
    );
    if (!result.rowCount) throw new NotFoundException("Active customer account was not found.");
  }

  private async assertActivePractitioner(
    client: PoolClient, practitionerId: string, role: PractitionerRole,
  ): Promise<void> {
    const query = role === "pandit"
      ? `SELECT 1 FROM users u
         JOIN pandit_profiles p ON p.user_id = u.id
         WHERE u.id::text = $1 AND u.status = 'active'
           AND p.verification_status IN ('verified', 'active') LIMIT 1`
      : `SELECT 1 FROM users u
         JOIN jyotishi_profiles p ON p.user_id = u.id
         WHERE u.id::text = $1 AND u.status = 'active'
           AND p.verification_status IN ('verified', 'active') LIMIT 1`;
    const result = await client.query(query, [practitionerId]);
    if (!result.rowCount) throw new NotFoundException("Verified and active practitioner account was not found.");
  }

  private async audit(client: PoolClient, actor: Actor, action: AuditAction, customerId: string,
    practitionerId: string | null, resourceType: AstrologyResourceType, resourceId: string | null,
    scope: string | null, outcome: "allowed" | "denied" | "completed", reason: string,
    correlationId: string): Promise<void> {
    const safeCorrelationId = requiredText(correlationId, "correlationId", 128);
    const safeReason = requiredText(reason, "audit reason", 500);
    await client.query(
      `INSERT INTO astrology_consent_audit_events
       (event_id, occurred_at_utc, actor_id, actor_role, action, customer_id, practitioner_id,
        resource_type, resource_id, scope, outcome, reason, correlation_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [randomUUID(), iso(new Date()), actor.id, actor.role, action, customerId, practitionerId,
        resourceType, resourceId, scope, outcome, safeReason, safeCorrelationId],
    );
  }


  async listCustomerConsents(customerId: string): Promise<Array<{
    consent_id: string; practitioner_id: string; practitioner_role: PractitionerRole;
    resource_type: AstrologyResourceType; resource_id: string | null; scopes: string[];
    status: "granted" | "revoked" | "expired"; granted_at_utc: string;
    expires_at_utc: string | null; revoked_at_utc: string | null; is_current: boolean;
  }>> {
    const authenticatedCustomerId = requiredText(customerId, "customerId");
    const result = await this.database.query(
      `SELECT consent_id, practitioner_id, practitioner_role, resource_type, resource_id,
              scopes, status, granted_at_utc, expires_at_utc, revoked_at_utc,
              (status = 'granted' AND revoked_at_utc IS NULL
               AND (expires_at_utc IS NULL OR expires_at_utc > now())) AS is_current
       FROM astrology_customer_consents
       WHERE customer_id = $1
       ORDER BY granted_at_utc DESC, consent_id DESC`,
      [authenticatedCustomerId],
    );
    return result.rows as Array<{
      consent_id: string; practitioner_id: string; practitioner_role: PractitionerRole;
      resource_type: AstrologyResourceType; resource_id: string | null; scopes: string[];
      status: "granted" | "revoked" | "expired"; granted_at_utc: string;
      expires_at_utc: string | null; revoked_at_utc: string | null; is_current: boolean;
    }>;
  }

  async grantConsent(input: {
    actor: Actor; customerId: string; practitionerId: string; practitionerRole: PractitionerRole;
    resourceType: AstrologyResourceType; resourceId?: string | null; scopes: AstrologyResourceScope[];
    expiresAtUtc?: string | null; purpose: string; correlationId?: string;
  }): Promise<{ consentId: string; status: "granted" }> {
    if (input.actor.role !== "customer" || input.actor.id !== input.customerId)
      throw new ForbiddenException("Only the customer can grant their own resource consent.");
    requiredText(input.customerId, "customerId");
    requiredText(input.practitionerId, "practitionerId");
    requiredText(input.purpose, "purpose");
    validateResource(input.resourceType, input.practitionerRole);
    const resourceId = optionalResourceId(input.resourceId);
    if (!Array.isArray(input.scopes) || input.scopes.length !== 1 ||
        input.scopes[0] !== SCOPE_BY_RESOURCE[input.resourceType])
      throw new ForbiddenException("Consent must contain the single read scope matching the resource type and a stated purpose.");
    const now = new Date();
    if (input.expiresAtUtc !== undefined && input.expiresAtUtc !== null && typeof input.expiresAtUtc !== "string")
      throw new ForbiddenException("Consent expiry must be a canonical future UTC timestamp or null.");
    const expires = input.expiresAtUtc === undefined || input.expiresAtUtc === null
      ? null : new Date(input.expiresAtUtc);
    if (input.expiresAtUtc !== undefined && input.expiresAtUtc !== null &&
        (!input.expiresAtUtc || !Number.isFinite(expires!.getTime()) ||
         expires!.toISOString() !== input.expiresAtUtc || expires! <= now))
      throw new ForbiddenException("Consent expiry must be a future timestamp.");
    const id = randomUUID(), correlationId = optionalCorrelationId(input.correlationId);
    await this.transaction(async client => {
      await this.assertActiveCustomer(client, input.customerId);
      await this.assertActivePractitioner(client, input.practitionerId, input.practitionerRole);
      await client.query(
        `INSERT INTO astrology_customer_consents
         (consent_id, customer_id, practitioner_id, practitioner_role, resource_type, resource_id,
          scopes, status, granted_at_utc, expires_at_utc, revoked_at_utc)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'granted',$8,$9,NULL)`,
        [id, input.customerId, input.practitionerId, input.practitionerRole, input.resourceType,
          resourceId, input.scopes, iso(now), expires ? iso(expires) : null],
      );
      await this.audit(client, input.actor, "consent_granted", input.customerId, input.practitionerId,
        input.resourceType, resourceId, input.scopes[0], "completed",
        input.purpose, correlationId);
    });
    return { consentId: id, status: "granted" };
  }

  async revokeConsent(input: { actor: Actor; customerId: string; consentId: string; reason: string; correlationId?: string }) {
    if (input.actor.role !== "customer" || input.actor.id !== input.customerId)
      throw new ForbiddenException("Only the customer can revoke their own consent.");
    requiredText(input.consentId, "consentId");
    requiredText(input.reason, "reason");
    const correlationId = optionalCorrelationId(input.correlationId);
    return this.transaction(async client => {
      const result = await client.query(
        `UPDATE astrology_customer_consents SET status='revoked', revoked_at_utc=$1
         WHERE consent_id=$2 AND customer_id=$3 AND status='granted'
         RETURNING practitioner_id, resource_type, resource_id, scopes[1] AS scope`,
        [iso(new Date()), input.consentId, input.customerId],
      );
      if (!result.rowCount) throw new NotFoundException("Active consent was not found.");
      const row = result.rows[0];
      await this.audit(client, input.actor, "consent_revoked", input.customerId, row.practitioner_id,
        row.resource_type, row.resource_id, row.scope, "completed", input.reason, correlationId);
      return { consentId: input.consentId, status: "revoked" as const };
    });
  }

  async createAssignment(input: {
    actor: Actor; customerId: string; practitionerId: string; practitionerRole: PractitionerRole;
    resourceType: AstrologyResourceType; resourceId?: string | null; reason: string; correlationId?: string;
  }) {
    if (input.actor.role !== "admin" && input.actor.role !== "super_admin")
      throw new ForbiddenException("Only authorized administrators can create practitioner assignments.");
    requiredText(input.customerId, "customerId");
    requiredText(input.practitionerId, "practitionerId");
    requiredText(input.reason, "reason");
    validateResource(input.resourceType, input.practitionerRole);
    const resourceId = optionalResourceId(input.resourceId);
    const correlationId = optionalCorrelationId(input.correlationId);
    const id = randomUUID();
    await this.transaction(async client => {
      await this.assertActiveCustomer(client, input.customerId);
      await this.assertActivePractitioner(client, input.practitionerId, input.practitionerRole);
      await client.query(
        `INSERT INTO astrology_practitioner_assignments
         (assignment_id, customer_id, practitioner_id, practitioner_role, resource_type, resource_id, assigned_by, assigned_at_utc)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [id, input.customerId, input.practitionerId, input.practitionerRole, input.resourceType,
          resourceId, input.actor.id, iso(new Date())],
      );
      await this.audit(client, input.actor, "assignment_created", input.customerId, input.practitionerId,
        input.resourceType, resourceId, null, "completed", input.reason, correlationId);
    });
    return { assignmentId: id, status: "active" as const };
  }

  async endAssignment(input: { actor: Actor; assignmentId: string; reason: string; correlationId?: string }) {
    if (input.actor.role !== "admin" && input.actor.role !== "super_admin")
      throw new ForbiddenException("Only authorized administrators can end practitioner assignments.");
    requiredText(input.assignmentId, "assignmentId");
    requiredText(input.reason, "reason");
    const correlationId = optionalCorrelationId(input.correlationId);
    return this.transaction(async client => {
      const result = await client.query(
        `UPDATE astrology_practitioner_assignments SET ended_at_utc=$1
         WHERE assignment_id=$2 AND ended_at_utc IS NULL
         RETURNING customer_id, practitioner_id, resource_type, resource_id`,
        [iso(new Date()), input.assignmentId],
      );
      if (!result.rowCount) throw new NotFoundException("Active assignment was not found.");
      const row = result.rows[0];
      await this.audit(client, input.actor, "assignment_ended", row.customer_id, row.practitioner_id,
        row.resource_type, row.resource_id, null, "completed", input.reason, correlationId);
      return { assignmentId: input.assignmentId, status: "ended" as const };
    });
  }

  /** Returns only assignment and consent metadata; never customer profile or birth details. */
  async listAssignedCustomersForPractitioner(input: {
    actor: Actor;
    practitionerRole: PractitionerRole;
  }): Promise<Array<{
    customer_id: string;
    resource_type: AstrologyResourceType;
    resource_id: string | null;
    assigned_at_utc: string;
    consent_granted_at_utc: string;
    consent_expires_at_utc: string | null;
  }>> {
    if ((input.actor.role !== "pandit" && input.actor.role !== "jyotishi") ||
        input.actor.role !== input.practitionerRole || !input.actor.id?.trim()) {
      throw new ForbiddenException("A matching authenticated practitioner session is required.");
    }
    const result = await this.database.query(
      `SELECT DISTINCT a.customer_id, a.resource_type, COALESCE(a.resource_id, c.resource_id) AS resource_id,
              a.assigned_at_utc, c.granted_at_utc AS consent_granted_at_utc,
              c.expires_at_utc AS consent_expires_at_utc
       FROM astrology_practitioner_assignments a
       JOIN users u ON u.id::text = a.practitioner_id AND u.status = 'active'
       LEFT JOIN pandit_profiles pp ON pp.user_id = u.id
       LEFT JOIN jyotishi_profiles jp ON jp.user_id = u.id
       JOIN users customer_account
         ON customer_account.id::text = a.customer_id AND customer_account.status = 'active'
       JOIN astrology_customer_consents c
         ON c.customer_id = a.customer_id
        AND c.practitioner_id = a.practitioner_id
        AND c.practitioner_role = a.practitioner_role
        AND c.resource_type = a.resource_type
        AND cardinality(c.scopes) = 1
        AND c.scopes[1] = CASE c.resource_type
          WHEN 'kundli' THEN 'kundli:read'
          WHEN 'consultation' THEN 'consultation:read'
          WHEN 'prediction' THEN 'prediction:read'
          WHEN 'remedy' THEN 'remedy:read'
        END
        AND (a.resource_id IS NULL OR c.resource_id IS NULL OR a.resource_id = c.resource_id)
       WHERE a.practitioner_id = $1
         AND a.practitioner_role = $2
         AND ((a.practitioner_role = 'pandit' AND pp.verification_status IN ('verified','active'))
           OR (a.practitioner_role = 'jyotishi' AND jp.verification_status IN ('verified','active')))
         AND a.ended_at_utc IS NULL
         AND a.assigned_at_utc <= now()
         AND c.status = 'granted'
         AND c.revoked_at_utc IS NULL
         AND (c.expires_at_utc IS NULL OR c.expires_at_utc > now())
         AND c.granted_at_utc <= now()
       ORDER BY a.assigned_at_utc DESC, a.customer_id ASC`,
      [input.actor.id, input.practitionerRole],
    );
    return result.rows as Array<{
      customer_id: string; resource_type: AstrologyResourceType; resource_id: string | null;
      assigned_at_utc: string; consent_granted_at_utc: string; consent_expires_at_utc: string | null;
    }>;
  }

  async hasAccess(input: {
    actor: Actor; customerId: string; practitionerRole?: PractitionerRole;
    resourceType: AstrologyResourceType; resourceId: string; requiredScope: AstrologyResourceScope;
    /** Set only after the resource query has verified its persisted owner. */
    verifiedResourceOwnerId?: string; correlationId?: string;
  }): Promise<boolean> {
    // Validate all runtime input before querying protected records or writing an audit event.
    requiredText(input?.actor?.id, "actorId");
    requiredText(input?.customerId, "customerId");
    requiredText(input?.resourceId, "resourceId");
    if (!["customer", "pandit", "jyotishi", "admin", "super_admin"].includes(input.actor.role)) {
      throw new ForbiddenException("A supported authenticated actor role is required.");
    }
    if (!RESOURCE_TYPES.has(input.resourceType)) {
      throw new ForbiddenException("A supported astrology resource type is required.");
    }
    if (input.requiredScope !== SCOPE_BY_RESOURCE[input.resourceType]) {
      throw new ForbiddenException("The requested scope does not match the resource type.");
    }
    if (input.verifiedResourceOwnerId !== undefined) {
      requiredText(input.verifiedResourceOwnerId, "verifiedResourceOwnerId");
    }
    if ((input.actor.role === "pandit" || input.actor.role === "jyotishi") &&
        input.practitionerRole !== input.actor.role) {
      throw new ForbiddenException("Practitioner role must match the authenticated session.");
    }
    const correlationId = optionalCorrelationId(input.correlationId);
    const now = new Date();
    let allowed = false;
    if (input.verifiedResourceOwnerId === input.customerId &&
        input.actor.role === "customer" && input.actor.id === input.customerId) {
      const customer = await this.database.query(
        "SELECT 1 FROM users WHERE id::text = $1 AND status = 'active' LIMIT 1",
        [input.customerId],
      );
      allowed = (customer.rowCount ?? 0) > 0;
    }
    if (input.verifiedResourceOwnerId === input.customerId &&
        (input.actor.role === "pandit" || input.actor.role === "jyotishi")) {
      const result = await this.database.query(
        `SELECT 1
         FROM astrology_customer_consents c
         JOIN users customer_account
           ON customer_account.id::text = c.customer_id AND customer_account.status = 'active'
         JOIN users u ON u.id::text = c.practitioner_id AND u.status = 'active'
         LEFT JOIN pandit_profiles pp ON pp.user_id = u.id
         LEFT JOIN jyotishi_profiles jp ON jp.user_id = u.id
         JOIN astrology_practitioner_assignments a
           ON a.customer_id=c.customer_id AND a.practitioner_id=c.practitioner_id
          AND a.practitioner_role=c.practitioner_role AND a.resource_type=c.resource_type
          AND (a.resource_id IS NULL OR a.resource_id=$5)
         WHERE c.customer_id=$1 AND c.practitioner_id=$2 AND c.practitioner_role=$3
           AND c.resource_type=$4 AND (c.resource_id IS NULL OR c.resource_id=$5)
           AND c.status='granted' AND cardinality(c.scopes)=1 AND c.scopes[1]=$6
           AND (c.expires_at_utc IS NULL OR c.expires_at_utc > $7)
           AND c.granted_at_utc <= $7 AND c.revoked_at_utc IS NULL
           AND ((c.practitioner_role = 'pandit' AND pp.verification_status IN ('verified','active'))
             OR (c.practitioner_role = 'jyotishi' AND jp.verification_status IN ('verified','active')))
           AND a.ended_at_utc IS NULL AND a.assigned_at_utc <= $7 LIMIT 1`,
        [input.customerId, input.actor.id, input.actor.role, input.resourceType,
          input.resourceId, input.requiredScope, iso(now)],
      );
      allowed = (result.rowCount ?? 0) > 0;
    }
    // Admin access is deliberately not granted by this practitioner-consent service.
    await this.transaction(client => this.audit(client, input.actor,
      allowed ? "access_allowed" : "access_denied", input.customerId,
      input.actor.role === "pandit" || input.actor.role === "jyotishi" ? input.actor.id : null,
      input.resourceType, input.resourceId, input.requiredScope,
      allowed ? "allowed" : "denied", "Scoped customer resource access decision",
      correlationId));
    return allowed;
  }
}
