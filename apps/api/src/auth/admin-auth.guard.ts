import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException } from "@nestjs/common";
import { AuthService } from "./auth.service";

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header = request.headers.authorization;
    if (typeof header !== "string" || !header.startsWith("Bearer ")) {
      throw new UnauthorizedException("Bearer session token required.");
    }
    request.adminUser = await this.auth.authenticate(header.slice(7));
    const path = String(request.originalUrl ?? request.url ?? "");
    const passwordChangeAllowed = path.includes("/admin/auth/me") || path.includes("/admin/auth/change-password");
    if (request.adminUser.must_change_password && !passwordChangeAllowed) {
      throw new ForbiddenException("Change your temporary password before continuing.");
    }
    return true;
  }
}
