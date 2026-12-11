import { CanActivate,ExecutionContext,ForbiddenException,Injectable,UnauthorizedException } from "@nestjs/common";
import { AuthService } from "./auth.service";

/** Authenticates a professional self-service session or an admin session for permission-checked research APIs. */
@Injectable()
export class ProfessionalPortalAuthGuard implements CanActivate {
  constructor(private readonly auth:AuthService) {}
  async canActivate(context:ExecutionContext):Promise<boolean> {
    const request=context.switchToHttp().getRequest();
    const header=request.headers.authorization;
    if(typeof header!=="string"||!header.startsWith("Bearer ")) throw new UnauthorizedException("Bearer session token required.");
    const user=await this.auth.authenticate(header.slice(7));
    if(user.must_change_password) throw new ForbiddenException("Change your temporary password before continuing.");
    if(user.session_audience==="pandit") {
      if(user.roles.length!==1||user.roles[0]!=="pandit") throw new ForbiddenException("Pandit portal access required.");
      request.panditUser=user; return true;
    }
    if(user.session_audience==="jyotishi") {
      if(user.roles.length!==1||user.roles[0]!=="jyotishi") throw new ForbiddenException("Jyotishi portal access required.");
      request.jyotishiUser=user; return true;
    }
    if(user.session_audience==="admin") {
      if(user.roles.includes("super_admin")||!user.roles.some(role=>["admin","support","finance","reviewer"].includes(role))) throw new ForbiddenException("Administrator portal access required.");
      request.adminUser=user; return true;
    }
    if(user.session_audience==="super_admin") {
      if(user.roles.length!==1||user.roles[0]!=="super_admin") throw new ForbiddenException("Super Admin portal access required.");
      request.adminUser=user; return true;
    }
    throw new ForbiddenException("Professional or administrator portal access required.");
  }
}