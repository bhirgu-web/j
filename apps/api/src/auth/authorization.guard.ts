import {
  CanActivate,
  ExecutionContext,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  PlatformRole,
  ROLE_METADATA_KEY,
} from "./roles";

export interface AuthenticatedPrincipal {
  userId: string;
  roles: PlatformRole[];
}

interface RequestWithPrincipal {
  user?: unknown;
}

function isPrincipal(value: unknown): value is AuthenticatedPrincipal {
  if (typeof value !== "object" || value === null) return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.userId === "string" &&
    candidate.userId.trim().length > 0 &&
    Array.isArray(candidate.roles) &&
    candidate.roles.every(
      (role): role is PlatformRole =>
        typeof role === "string" &&
        [
          "customer",
          "pandit",
          "jyotishi",
          "reviewer",
          "support",
          "finance",
          "admin",
          "super_admin",
        ].includes(role),
    )
  );
}

@Injectable()
export class AuthorizationGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<PlatformRole[]>(
      ROLE_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );

    // This guard is opt-in. Routes without @Roles metadata are unchanged.
    if (requiredRoles === undefined) return true;
    if (!Array.isArray(requiredRoles) || requiredRoles.length === 0) {
      return false;
    }

    const request = context.switchToHttp().getRequest<RequestWithPrincipal>();
    const principal = request.user;
    if (!isPrincipal(principal)) return false;

    return requiredRoles.some((role) => principal.roles.includes(role));
  }
}
