import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

const ASSIGNABLE_ROLE_CODES = new Set([
  "admin",
  "super_admin",
  "support",
  "finance",
  "reviewer",
  "operations",
]);

export type RoleChangeAction = "assign" | "revoke";

@Injectable()
export class RoleManagementService {
  constructor(private readonly database: DatabaseService) {}

  async changeRole(actorUserId: string, targetUserId: string, roleCode: string, action: RoleChangeAction) {
    if (actorUserId === targetUserId) {
      throw new ForbiddenException("You cannot change your own roles.");
    }
    if (!ASSIGNABLE_ROLE_CODES.has(roleCode)) {
      throw new ForbiddenException("This role cannot be assigned through role management.");
    }
    if (action !== "assign" && action !== "revoke") {
      throw new ConflictException("A valid role change action is required.");
    }

    return this.database.withTransaction(async (client) => {
      // The role row is a per-role mutex. It serializes all application-level
      // grants/revocations of super_admin, including concurrent last-admin checks.
      const role = await client.query<{ id: string }>(
        "SELECT id FROM roles WHERE code = $1 FOR UPDATE",
        [roleCode],
      );
      if (!role.rows[0]) throw new NotFoundException("Role not found.");

      const target = await client.query<{ id: string; status: string }>(
        "SELECT id, status FROM users WHERE id = $1 FOR UPDATE",
        [targetUserId],
      );
      if (!target.rows[0]) throw new NotFoundException("User not found.");
      if (action === "assign" && target.rows[0].status !== "active") {
        throw new ConflictException("Roles can only be assigned to active accounts.");
      }

      if (action === "revoke" && roleCode === "super_admin") {
        const activeAdmins = await client.query<{ count: number | string }>(
          `SELECT count(*)::int AS count
           FROM user_roles
           JOIN users ON users.id = user_roles.user_id
           WHERE user_roles.role_id = $1 AND users.status = 'active'`,
          [role.rows[0].id],
        );
        if (Number(activeAdmins.rows[0]?.count ?? 0) <= 1) {
          throw new ConflictException("The last active Super Admin cannot be removed.");
        }
      }

      const changed = action === "assign"
        ? await client.query(
            `INSERT INTO user_roles (user_id, role_id, assigned_by)
             VALUES ($1, $2, $3)
             ON CONFLICT (user_id, role_id) DO NOTHING
             RETURNING user_id`,
            [targetUserId, role.rows[0].id, actorUserId],
          )
        : await client.query(
            "DELETE FROM user_roles WHERE user_id = $1 AND role_id = $2 RETURNING user_id",
            [targetUserId, role.rows[0].id],
          );

      if (changed.rowCount !== 1) {
        throw new ConflictException(action === "assign" ? "User already has this role." : "User does not have this role.");
      }

      // Role changes invalidate existing sessions so privilege changes take effect
      // only after a fresh authentication and (for admins) MFA step-up.
      await client.query(
        "UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL",
        [targetUserId],
      );
      const auditAction = action === "assign" ? "admin.role.assigned" : "admin.role.revoked";
      await client.query(
        `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type, metadata)
         VALUES ($1, $2, $3, 'user', $2, $3, jsonb_build_object('role_code', $4, 'change', $5))`,
        [actorUserId, targetUserId, auditAction, roleCode, action],
      );

      return { userId: targetUserId, role: roleCode, action, sessionsRevoked: true };
    });
  }
}
