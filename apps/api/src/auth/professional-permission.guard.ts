import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { DatabaseService } from "../database/database.service";
import { ADMIN_PERMISSION_KEY } from "./admin-permission.guard";

@Injectable()
export class ProfessionalPermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly database: DatabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<string>(ADMIN_PERMISSION_KEY, [context.getHandler(), context.getClass()]);
    if (typeof permission !== "string" || permission.trim().length === 0) {
      throw new ForbiddenException("Professional API permission metadata is required.");
    }

    const request = context.switchToHttp().getRequest();
    const candidates = [
      { user: request.adminUser, audiences: ["admin", "super_admin"] },
      { user: request.panditUser, audiences: ["pandit"] },
      { user: request.jyotishiUser, audiences: ["jyotishi"] },
    ].filter((item) => item.user);
    const identity = candidates[0];
    if (
      candidates.length !== 1 ||
      !identity ||
      typeof identity.user.id !== "string" ||
      !identity.user.id.trim() ||
      !identity.audiences.includes(identity.user.session_audience) ||
      identity.user.must_change_password
    ) {
      throw new ForbiddenException("A valid professional portal session is required.");
    }

    const result = await this.database.query<{ allowed: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM user_roles ur
         JOIN role_permissions rp ON rp.role_id = ur.role_id
         WHERE ur.user_id = $1 AND rp.permission_code = $2
       ) AS allowed`,
      [identity.user.id, permission],
    );
    if (!result.rows[0]?.allowed) {
      throw new ForbiddenException("You do not have permission to perform this action.");
    }
    return true;
  }
}
