import { CanActivate,ExecutionContext,ForbiddenException,Injectable,UnauthorizedException } from "@nestjs/common";
import { AuthService } from "./auth.service";

@Injectable()
export class JyotishiAuthGuard implements CanActivate {
  constructor(private readonly auth:AuthService) {}
  async canActivate(context:ExecutionContext):Promise<boolean> {
    const request=context.switchToHttp().getRequest();
    const header=request.headers.authorization;
    if(typeof header!=="string"||!header.startsWith("Bearer "))throw new UnauthorizedException("Bearer session token required.");
    request.jyotishiUser=await this.auth.authenticate(header.slice(7));
    if(request.jyotishiUser.session_audience!=="jyotishi"||request.jyotishiUser.roles.length!==1||request.jyotishiUser.roles[0]!=="jyotishi")throw new ForbiddenException("Jyotishi portal access required.");
    const routePath=`${request.baseUrl??""}${typeof request.route?.path==="string"?request.route.path:""}`.replace(/^\/api\/v1(?=\/)/,"");
    const allowed=["/jyotishi/auth/me","/jyotishi/auth/change-password","/jyotishi/auth/logout","/jyotishi/profile","/jyotishi/application"].includes(routePath);
    if(request.jyotishiUser.must_change_password&&!allowed)throw new ForbiddenException("Change your temporary password before continuing.");
    return true;
  }
}
