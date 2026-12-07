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
    const audience=request.panditUser.session_audience;
    const expectedRole=audience==="pandit"?"pandit":audience==="jyotishi"?"jyotishi":null;
    if(!expectedRole||request.panditUser.roles.length!==1||request.panditUser.roles[0]!==expectedRole)throw new ForbiddenException("Professional portal access required.");
    const path=String(request.originalUrl??request.url??"");
    const allowed=path.includes("/pandit/auth/me")||path.includes("/pandit/auth/change-password");
    if(request.panditUser.must_change_password&&!allowed)throw new ForbiddenException("Change your temporary password before continuing.");
    return true;
  }
}
