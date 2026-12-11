import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { DatabaseService } from "../database/database.service";

export const ADMIN_PERMISSION_KEY = "admin_permission";

@Injectable()
export class AdminPermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly database: DatabaseService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<string>(ADMIN_PERMISSION_KEY, [context.getHandler(), context.getClass()]);
    if (typeof permission !== "string" || !permission.trim()) {
      throw new ForbiddenException("Administrator permission metadata is required.");
    }
    const request = context.switchToHttp().getRequest();
    const userId = request.adminUser?.id;
    if (!userId || request.adminUser?.must_change_password) throw new ForbiddenException("Administrator session is not ready.");
    const result = await this.database.query<{ allowed: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM user_roles ur
         JOIN role_permissions rp ON rp.role_id = ur.role_id
         WHERE ur.user_id = $1 AND rp.permission_code = $2
       ) AS allowed`, [userId, permission]);
    if (!result.rows[0]?.allowed) throw new ForbiddenException("You do not have permission to perform this action.");
    return true;
  }
}
