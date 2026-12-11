import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { PublicUser } from "./auth.service";
import { REQUIRED_ROLES_KEY } from "./roles.decorator";

type AuthenticatedRequest = Request & { user?: PublicUser };

export function hasExactSuperAdminRole(roles: string[]): boolean {
  return Array.isArray(roles) && roles.length === 1 && roles[0] === "super_admin";
}

export function hasRecentAdminMfa(verifiedAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!verifiedAt) return false;
  const timestamp = new Date(verifiedAt).getTime();
  return Number.isFinite(timestamp) && timestamp > nowMs - 10 * 60 * 1000 && timestamp <= nowMs + 30_000;
}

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

    if (requiredRoles.length === 1 && requiredRoles[0] === "super_admin" && !hasExactSuperAdminRole(request.user.roles)) {
      throw new ForbiddenException("Super Admin routes require the exact Super Admin role.");
    }

    const allowed = requiredRoles.some((role) => request.user?.roles.includes(role));
    if (!allowed) throw new ForbiddenException("You do not have permission to access this resource.");

    const privileged = request.user.roles.some((role) => role === "admin" || role === "super_admin");
    if (privileged) {
      if (!hasRecentAdminMfa(request.user.adminMfaVerifiedAt)) throw new ForbiddenException("Recent administrator MFA verification is required.");
    }
    return true;
  }
}
