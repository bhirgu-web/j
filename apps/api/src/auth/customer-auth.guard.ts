import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { AuthService } from "./auth.service";
@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header = request.headers.authorization;
    if (typeof header !== "string" || !header.startsWith("Bearer ")) throw new UnauthorizedException("Customer session required.");
    const user = await this.auth.authenticate(header.slice(7));
    if (user.session_audience !== "customer" || user.roles.length !== 1 || user.roles[0] !== "customer") throw new ForbiddenException("Customer access required.");
    request.customerUser = user;
    return true;
  }
}
