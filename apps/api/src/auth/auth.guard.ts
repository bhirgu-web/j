import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { AuthService, PublicUser } from "./auth.service";
import { isTrustedAuthOrigin } from "./auth-origin";

const SESSION_COOKIE = "kpf_session";

type AuthenticatedRequest = Request & { user?: PublicUser };

function readSessionCookie(request: Request): string | undefined {
  const cookieHeader = request.headers.cookie ?? "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== SESSION_COOKIE) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const method = (request.method ?? "GET").toUpperCase();
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
      const configured = (process.env.WEB_ORIGIN ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
      if (!isTrustedAuthOrigin(request.headers.origin, configured, process.env.NODE_ENV)) {
        throw new ForbiddenException("Request origin is not allowed.");
      }
    }
    const user = await this.auth.getUserBySession(readSessionCookie(request));
    if (!user) throw new UnauthorizedException("Authentication required.");
    request.user = user;
    return true;
  }
}
