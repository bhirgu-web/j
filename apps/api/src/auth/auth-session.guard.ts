import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { QueryResultRow } from "pg";
import { DatabaseService } from "../database/database.service";
import { PlatformRole } from "./roles";

const SESSION_COOKIE_NAME = "kp_session";
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

interface SessionRequest {
  headers?: { cookie?: string };
  user?: { userId: string; roles: PlatformRole[] };
}

interface SessionRow extends QueryResultRow {
  user_id: string;
  roles: string[];
}

function readSessionCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  const matches = cookieHeader.split(";").map((part) => part.trim())
    .filter((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (matches.length !== 1) return null;
  const token = matches[0].slice(SESSION_COOKIE_NAME.length + 1);
  if (!SESSION_TOKEN_PATTERN.test(token)) return null;
  if (Buffer.from(token, "base64url").length !== 32) return null;
  return token;
}

@Injectable()
export class AuthSessionGuard implements CanActivate {
  constructor(private readonly database: DatabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const token = readSessionCookie(request.headers?.cookie);
    if (!token) throw new UnauthorizedException("Authentication required");
    if (!this.database.configured) {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }

    const digest = createHash("sha256").update(token, "utf8").digest();
    let result;
    try {
      result = await this.database.query<SessionRow>(
        `SELECT u.id AS user_id,
                COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), ARRAY[]::text[]) AS roles
           FROM auth_sessions s
           JOIN users u ON u.id = s.user_id
           LEFT JOIN user_roles ur ON ur.user_id = u.id
           LEFT JOIN roles r ON r.id = ur.role_id
          WHERE s.token_digest = $1
            AND s.revoked_at IS NULL
            AND s.expires_at > now()
            AND u.status = 'active'
          GROUP BY u.id
          LIMIT 1`,
        [digest],
      );
    } catch {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }

    const session = result.rows[0];
    if (!session || !Array.isArray(session.roles)) {
      throw new UnauthorizedException("Invalid or expired session");
    }

    const validRoles = new Set<string>([
      "customer", "pandit", "jyotishi", "reviewer",
      "support", "finance", "admin", "super_admin",
    ]);
    const roles = session.roles.filter(
      (role): role is PlatformRole => typeof role === "string" && validRoles.has(role),
    );
    if (roles.length !== session.roles.length) {
      throw new UnauthorizedException("Invalid session role data");
    }

    request.user = { userId: session.user_id, roles };
    return true;
  }
}
