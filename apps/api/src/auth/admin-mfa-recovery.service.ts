import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import type { PublicUser } from "./auth.service";
import { hasRecentAdminMfa } from "./roles.guard";

type RecoveryRequestRow = {
  id: string;
  target_user_id: string;
  requested_by: string;
  request_reason: string;
  status: string;
  expires_at: Date;
};

@Injectable()
export class AdminMfaRecoveryService {
  constructor(private readonly database: DatabaseService) {}

  private assertFreshSuperAdmin(user: PublicUser) {
    if (!Array.isArray(user.roles) || user.roles.length !== 1 || user.roles[0] !== "super_admin") {
      throw new ForbiddenException("Super Admin role required.");
    }
    if (!hasRecentAdminMfa(user.adminMfaVerifiedAt)) {
      throw new ForbiddenException("Fresh MFA verification is required.");
    }
  }

  async request(user: PublicUser, targetUserId: string, reason: string) {
    this.assertFreshSuperAdmin(user);
    if (user.id === targetUserId) {
      throw new ForbiddenException("A Super Admin cannot request MFA recovery for their own account.");
    }
    if (reason.trim().length < 20 || reason.trim().length > 500) {
      throw new ConflictException("Provide a recovery reason between 20 and 500 characters.");
    }

    return this.database.withTransaction(async (client) => {
      const target = await client.query<{ id: string; status: string; is_admin: boolean }>(
        `SELECT users.id, users.status,
                EXISTS (
                  SELECT 1 FROM user_roles JOIN roles ON roles.id = user_roles.role_id
                  WHERE user_roles.user_id = users.id AND roles.code IN ('admin', 'super_admin')
                ) AS is_admin
         FROM users WHERE users.id = $1 FOR UPDATE`,
        [targetUserId],
      );
      if (!target.rows[0] || target.rows[0].status !== "active" || !target.rows[0].is_admin) {
        throw new NotFoundException("Active administrator account not found.");
      }
      // Expire stale requests before inserting; only one live request is allowed per target.
      const expired = await client.query<{ id: string }>(
        `UPDATE admin_mfa_recovery_requests
         SET status = 'expired', decided_by = $2, decided_at = now()
         WHERE target_user_id = $1 AND status = 'pending' AND expires_at <= now()
         RETURNING id`,
        [targetUserId, user.id],
      );
      for (const item of expired.rows) {
        await client.query(
          `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type)
           VALUES ($1, $2, 'admin.mfa.recovery_expired', 'admin_mfa_recovery_request', $3,
                   'admin.mfa.recovery_expired')`,
          [user.id, targetUserId, item.id],
        );
      }
      const credential = await client.query<{ id: string }>(
        `SELECT id FROM admin_mfa_credentials
         WHERE user_id = $1 AND confirmed_at IS NOT NULL AND disabled_at IS NULL
         FOR UPDATE`,
        [targetUserId],
      );
      if (!credential.rows[0]) {
        throw new ConflictException("Target administrator has no enabled MFA credential to recover.");
      }
      const created = await client.query<{ id: string; expires_at: Date }>(
        `INSERT INTO admin_mfa_recovery_requests (target_user_id, requested_by, request_reason)
         VALUES ($1, $2, $3)
         RETURNING id, expires_at`,
        [targetUserId, user.id, reason.trim()],
      );
      await client.query(
        `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type, metadata)
         VALUES ($1, $2, 'admin.mfa.recovery_requested', 'admin_mfa_recovery_request', $3,
                 'admin.mfa.recovery_requested', jsonb_build_object('reason', $4::text))`,
        [user.id, targetUserId, created.rows[0].id, reason.trim()],
      );
      return { requestId: created.rows[0].id, status: "pending", expiresAt: created.rows[0].expires_at };
    });
  }

  async listPending(user: PublicUser) {
    this.assertFreshSuperAdmin(user);
    const result = await this.database.query(
      `SELECT requests.id, requests.target_user_id, target.email AS target_email,
              requests.requested_by, requester.email AS requested_by_email,
              requests.request_reason, requests.created_at, requests.expires_at
       FROM admin_mfa_recovery_requests requests
       JOIN users target ON target.id = requests.target_user_id
       JOIN users requester ON requester.id = requests.requested_by
       WHERE requests.status = 'pending' AND requests.expires_at > now()
       ORDER BY requests.created_at ASC
       LIMIT 100`,
    );
    return { requests: result.rows };
  }

  async decide(user: PublicUser, requestId: string, decision: "approve" | "reject", reason?: string) {
    this.assertFreshSuperAdmin(user);
    if (decision === "reject" && (!reason || reason.trim().length < 20 || reason.trim().length > 500)) {
      throw new ConflictException("A rejection reason between 20 and 500 characters is required.");
    }

    return this.database.withTransaction(async (client) => {
      // Read the immutable target ID first, then lock target -> request. Request creation
      // uses the same lock order, avoiding a target/request row-lock deadlock.
      const snapshot = await client.query<RecoveryRequestRow>(
        `SELECT id, target_user_id, requested_by, request_reason, status, expires_at
         FROM admin_mfa_recovery_requests WHERE id = $1`,
        [requestId],
      );
      const initial = snapshot.rows[0];
      if (!initial) throw new NotFoundException("Recovery request not found.");
      if (initial.requested_by === user.id || initial.target_user_id === user.id) {
        throw new ForbiddenException("The requester and target administrator cannot approve or reject this recovery.");
      }
      await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [initial.target_user_id]);
      const locked = await client.query<RecoveryRequestRow>(
        `SELECT id, target_user_id, requested_by, request_reason, status, expires_at
         FROM admin_mfa_recovery_requests WHERE id = $1 FOR UPDATE`,
        [requestId],
      );
      const request = locked.rows[0];
      if (!request) throw new NotFoundException("Recovery request not found.");
      if (request.requested_by === user.id || request.target_user_id === user.id) {
        throw new ForbiddenException("The requester and target administrator cannot approve or reject this recovery.");
      }
      if (request.status !== "pending") throw new ConflictException("Recovery request has already been decided.");
      if (request.expires_at.getTime() <= Date.now()) {
        await client.query(
          `UPDATE admin_mfa_recovery_requests
           SET status = 'expired', decided_by = $2, decided_at = now()
           WHERE id = $1 AND status = 'pending'`,
          [requestId, user.id],
        );
        await client.query(
          `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type)
           VALUES ($1, $2, 'admin.mfa.recovery_expired', 'admin_mfa_recovery_request', $3,
                   'admin.mfa.recovery_expired')`,
          [user.id, request.target_user_id, requestId],
        );
        return { requestId, status: "expired", targetUserId: request.target_user_id,
          mfaCredentialReset: false, sessionsRevoked: false };
      }

      const target = await client.query<{ id: string; status: string; is_admin: boolean }>(
        `SELECT users.id, users.status,
                EXISTS (
                  SELECT 1 FROM user_roles JOIN roles ON roles.id = user_roles.role_id
                  WHERE user_roles.user_id = users.id AND roles.code IN ('admin', 'super_admin')
                ) AS is_admin
         FROM users WHERE users.id = $1 FOR UPDATE`,
        [request.target_user_id],
      );
      if (!target.rows[0] || target.rows[0].status !== "active" || !target.rows[0].is_admin) {
        throw new ConflictException("Target administrator is no longer active; recovery cannot proceed.");
      }

      const nextStatus = decision === "approve" ? "approved" : "rejected";
      const auditAction = decision === "approve" ? "admin.mfa.recovery_approved" : "admin.mfa.recovery_rejected";
      const updated = await client.query(
        `UPDATE admin_mfa_recovery_requests
         SET status = $2, decided_by = $3, decided_at = now(), decision_reason = $4
         WHERE id = $1 AND status = 'pending'`,
        [requestId, nextStatus, user.id, reason?.trim() ?? null],
      );
      if (updated.rowCount !== 1) throw new ConflictException("Recovery request changed concurrently.");

      if (decision === "approve") {
        // Delete credential (and its recovery-code hashes by FK cascade), then revoke
        // every target session. The account must re-enroll MFA on a fresh login.
        await client.query("DELETE FROM admin_mfa_credentials WHERE user_id = $1", [request.target_user_id]);
        await client.query(
          "UPDATE sessions SET revoked_at = now(), mfa_verified_at = NULL, mfa_method = NULL WHERE user_id = $1 AND revoked_at IS NULL",
          [request.target_user_id],
        );
      }

      await client.query(
        `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type, metadata)
         VALUES ($1, $2, $3, 'admin_mfa_recovery_request', $4, $3,
                 jsonb_build_object('decision', $5::text, 'reason', $6::text, 'requester_id', $7::text))`,
        [user.id, request.target_user_id, auditAction, requestId,
          decision, reason?.trim() ?? null, request.requested_by],
      );
      return {
        requestId,
        status: nextStatus,
        targetUserId: request.target_user_id,
        mfaCredentialReset: decision === "approve",
        sessionsRevoked: decision === "approve",
      };
    });
  }
}
