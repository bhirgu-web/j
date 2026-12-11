import { CanActivate,ExecutionContext,Injectable,UnauthorizedException,ForbiddenException } from "@nestjs/common";
import { AuthService } from "./auth.service";
@Injectable()
export class PanditAuthGuard implements CanActivate {
  constructor(private readonly auth:AuthService) {}
  async canActivate(context:ExecutionContext):Promise<boolean> {
    const request=context.switchToHttp().getRequest();
    const header=request.headers.authorization;
    if(typeof header!=="string"||!header.startsWith("Bearer "))throw new UnauthorizedException("Bearer session token required.");
    request.panditUser=await this.auth.authenticate(header.slice(7));
    if(request.panditUser.session_audience!=="pandit"||request.panditUser.roles.length!==1||request.panditUser.roles[0]!=="pandit")throw new ForbiddenException("Pandit portal access required.");
    const routePath=`${request.baseUrl??""}${typeof request.route?.path==="string"?request.route.path:""}`.replace(/^\/api\/v1(?=\/)/,"");
    const allowed=["/pandit/auth/me","/pandit/auth/change-password","/pandit/auth/logout"].includes(routePath);
    if(request.panditUser.must_change_password&&!allowed)throw new ForbiddenException("Change your temporary password before continuing.");
    return true;
  }
}
