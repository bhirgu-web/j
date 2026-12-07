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
    const path=String(request.originalUrl??request.url??"");
    const allowed=path.includes("/jyotishi/auth/me")||path.includes("/jyotishi/auth/change-password")||path.includes("/jyotishi/auth/logout");
    if(request.jyotishiUser.must_change_password&&!allowed)throw new ForbiddenException("Change your temporary password before continuing.");
    return true;
  }
}
