import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (!request.adminUser?.roles?.includes("super_admin")) throw new ForbiddenException("Super Admin access required.");
    const routePath=`${request.baseUrl??""}${typeof request.route?.path==="string"?request.route.path:""}`.replace(/^\/api\/v1(?=\/)/,"");
    const passwordChangeAllowed=["/super-admin/auth/me","/super-admin/auth/change-password","/super-admin/auth/logout"].includes(routePath);
    if(request.adminUser.must_change_password&&!passwordChangeAllowed)throw new ForbiddenException("Change your temporary password before continuing.");
    return true;
  }
}
