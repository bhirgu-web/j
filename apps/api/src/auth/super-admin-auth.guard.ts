import { CanActivate,ExecutionContext,Injectable,UnauthorizedException } from "@nestjs/common";
import { AuthService } from "./auth.service";
@Injectable()
export class SuperAdminAuthGuard implements CanActivate {
  constructor(private readonly auth:AuthService) {}
  async canActivate(context:ExecutionContext):Promise<boolean> {
    const request=context.switchToHttp().getRequest();
    const header=request.headers.authorization;
    if(typeof header!=="string"||!header.startsWith("Bearer "))throw new UnauthorizedException("Bearer session token required.");
    request.adminUser=await this.auth.authenticate(header.slice(7));
    if(request.adminUser.session_audience!=="super_admin"||!request.adminUser.roles.length!==1||request.adminUser.roles[0]!=="super_admin")throw new UnauthorizedException("Super Admin portal session required.");
    return true;
  }
}
