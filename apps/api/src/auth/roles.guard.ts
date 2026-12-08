import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { PublicUser } from "./auth.service";
import { REQUIRED_ROLES_KEY } from "./roles.decorator";

type AuthenticatedRequest = Request & { user?: PublicUser };

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Routes without role metadata are unaffected; attach this guard only to protected controllers/routes.
    if (requiredRoles === undefined) return true;
    if (requiredRoles.length === 0) {
      throw new ForbiddenException("Route role policy is misconfigured.");
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) throw new UnauthorizedException("Authentication required.");

    const allowed = requiredRoles.some((role) => request.user?.roles.includes(role));
    if (!allowed) throw new ForbiddenException("You do not have permission to access this resource.");
    return true;
  }
}
