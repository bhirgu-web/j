import { CanActivate,ExecutionContext,Injectable,UnauthorizedException,ForbiddenException } from "@nestjs/common";
import { AuthService } from "./auth.service";
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(private readonly auth:AuthService) {}
  async canActivate(context:ExecutionContext):Promise<boolean> {
    const request=context.switchToHttp().getRequest();
    const header=request.headers.authorization;
    if(typeof header!=="string"||!header.startsWith("Bearer "))throw new UnauthorizedException("Bearer session token required.");
    request.adminUser=await this.auth.authenticate(header.slice(7));
    const user=request.adminUser;
    const isSuperAdmin=user.session_audience==="super_admin"&&Array.isArray(user.roles)&&user.roles.length===1&&user.roles[0]==="super_admin";
    const isStaffAdmin=user.session_audience==="admin"&&Array.isArray(user.roles)&&user.roles.length>0&&user.roles.every((role:string)=>["admin","support","finance","reviewer"].includes(role));
    if(!isSuperAdmin&&!isStaffAdmin)throw new ForbiddenException("Administrator portal access required.");
    const routePathRaw=`${request.baseUrl??""}${typeof request.route?.path==="string"?request.route.path:""}`;
    const routePath=routePathRaw.startsWith("/api/v1/")?routePathRaw.slice("/api/v1".length):routePathRaw;
    const passwordChangeAllowed=["/admin/auth/me","/admin/auth/change-password","/admin/auth/logout"].includes(routePath);
    if(user.must_change_password&&!passwordChangeAllowed)throw new ForbiddenException("Change your temporary password before continuing.");
    return true;
  }
}
