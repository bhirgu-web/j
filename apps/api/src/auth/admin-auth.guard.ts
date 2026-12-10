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
    if(!["admin","super_admin"].includes(request.adminUser.session_audience)||!request.adminUser.roles.some((role:string)=>["admin","support","finance","reviewer","super_admin"].includes(role)))throw new ForbiddenException("Administrator portal access required.");
    const routePath=`${request.baseUrl??""}${typeof request.route?.path==="string"?request.route.path:""}`.replace(/^\/api\/v1(?=\/)/,"");
    const passwordChangeAllowed=["/admin/auth/me","/admin/auth/change-password","/admin/auth/logout"].includes(routePath);
    if(request.adminUser.must_change_password&&!passwordChangeAllowed)throw new ForbiddenException("Change your temporary password before continuing.");
    return true;
  }
}
