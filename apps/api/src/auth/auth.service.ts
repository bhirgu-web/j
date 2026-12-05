import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import { hashPassword, hashSessionToken, verifyPassword } from "./password";

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

type AuthUser = {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  must_change_password: boolean;
  roles: string[];
};

@Injectable()
export class AuthService {
  constructor(private readonly database: DatabaseService) {}

  private get secret(): string {
    const secret = process.env.AUTH_TOKEN_SECRET;
    if (!secret || secret.length < 32) {
      throw new Error("AUTH_TOKEN_SECRET must be configured with at least 32 characters.");
    }
    return secret;
  }

  private sign(payload: Record<string, unknown>): string {
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signature = createHmac("sha256", this.secret).update(body).digest("base64url");
    return `${body}.${signature}`;
  }

  private verify(token: string): { sub: string; exp: number } {
    const [body, signature] = token.split(".");
    if (!body || !signature) throw new UnauthorizedException("Invalid session.");
    const expected = createHmac("sha256", this.secret).update(body).digest();
    const actual = Buffer.from(signature, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new UnauthorizedException("Invalid session.");
    }
    try {
      const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
      if (typeof payload.sub !== "string" || typeof payload.exp !== "number" || payload.exp < Date.now()) {
        throw new UnauthorizedException("Session expired.");
      }
      return payload;
    } catch {
      throw new UnauthorizedException("Invalid session.");
    }
  }

  async login(usernameInput: unknown, passwordInput: unknown) {
    if (typeof usernameInput !== "string" || typeof passwordInput !== "string") {
      throw new BadRequestException("Username and password are required.");
    }
    const username = usernameInput.trim();
    if (!username || passwordInput.length > 256) throw new BadRequestException("Invalid credentials.");
    const result = await this.database.query<AuthUser>(
      `SELECT u.id, u.username, u.display_name, u.password_hash, u.must_change_password,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE lower(u.username) = lower($1) AND u.status = 'active'
       GROUP BY u.id`,
      [username],
    );
    const user = result.rows[0];
    if (!user?.password_hash || !(await verifyPassword(passwordInput, user.password_hash))) {
      throw new UnauthorizedException("Username or password is incorrect.");
    }
    if (!user.roles.some((role) => ["admin", "super_admin"].includes(role))) {
      throw new ForbiddenException("Administrator access required.");
    }
    const rawToken = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await this.database.query(
      "INSERT INTO auth_sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
      [user.id, hashSessionToken(rawToken), expiresAt],
    );
    return {
      accessToken: this.sign({ sub: user.id, exp: expiresAt.getTime() }),
      sessionToken: rawToken,
      expiresAt: expiresAt.toISOString(),
      mustChangePassword: user.must_change_password,
      user: { id: user.id, username: user.username, displayName: user.display_name, roles: user.roles },
    };
  }

  async authenticate(token: string) {
    const payload = this.verify(token);
    const session = await this.database.query<{ id: string; username: string; display_name: string; roles: string[]; must_change_password: boolean }>(
      `SELECT u.id, u.username, u.display_name, u.must_change_password,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE s.user_id = $1 AND s.token_hash = $2 AND s.expires_at > now() AND u.status = 'active'
       GROUP BY u.id`,
      [payload.sub, hashSessionToken(token)],
    );
    const user = session.rows[0];
    if (!user) throw new UnauthorizedException("Session is invalid or expired.");
    await this.database.query("UPDATE auth_sessions SET last_used_at = now() WHERE token_hash = $1", [hashSessionToken(token)]);
    return user;
  }

  async changePassword(userId: string, currentPassword: unknown, newPassword: unknown) {
    if (typeof currentPassword !== "string" || typeof newPassword !== "string" || newPassword.length < 12 || newPassword.length > 256) {
      throw new BadRequestException("New password must contain at least 12 characters.");
    }
    const result = await this.database.query<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = $1 AND status = 'active'",
      [userId],
    );
    const row = result.rows[0];
    if (!row?.password_hash || !(await verifyPassword(currentPassword, row.password_hash))) {
      throw new UnauthorizedException("Current password is incorrect.");
    }
    const passwordHash = await hashPassword(newPassword);
    await this.database.query(
      "UPDATE users SET password_hash = $1, must_change_password = false, updated_at = now() WHERE id = $2",
      [passwordHash, userId],
    );
    await this.database.query("DELETE FROM auth_sessions WHERE user_id = $1", [userId]);
    await this.database.query(
      "INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id) VALUES ($1, 'auth.password_changed', 'user', $1)",
      [userId],
    );
    return { success: true, message: "Password changed. Please sign in again." };
  }
}
