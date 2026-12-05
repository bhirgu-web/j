import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (!request.adminUser?.roles?.includes("super_admin")) throw new ForbiddenException("Super Admin access required.");
    if (request.adminUser.must_change_password) throw new ForbiddenException("Change your temporary password before continuing.");
    return true;
  }
}
