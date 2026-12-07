import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (!request.adminUser?.roles?.includes("super_admin")) throw new ForbiddenException("Super Admin access required.");
    const path=String(request.originalUrl??request.url??"");
    const passwordChangeAllowed=path.includes("/super-admin/auth/me")||path.includes("/super-admin/auth/change-password")||path.includes("/super-admin/auth/logout");
    if(request.adminUser.must_change_password&&!passwordChangeAllowed)throw new ForbiddenException("Change your temporary password before continuing.");
    return true;
  }
}
