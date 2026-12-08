import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { DatabaseService } from "../database/database.service";

const scrypt = (password: string, salt: Buffer, keyLength: number, options: { N: number; r: number; p: number; maxmem: number }) =>
  new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;
const PASSWORD_COST = 32768;

type UserRecord = {
  id: string;
  email: string;
  password_hash: string;
  status: string;
};

export type PublicUser = {
  id: string;
  email: string;
  status: string;
  emailVerified: boolean;
  roles: string[];
  adminMfaVerifiedAt?: string | null;
};

@Injectable()
export class AuthService {
  constructor(private readonly database: DatabaseService) {}

  private sha256(value: string): string {
    return createHash("sha256").update(value).digest("hex");
  }

  private async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16);
    const derived = (await scrypt(password, salt, 64, {
      N: PASSWORD_COST,
      r: 8,
      p: 1,
      maxmem: 64 * 1024 * 1024,
    })) as Buffer;
    return `scrypt$${PASSWORD_COST}$8$1$${salt.toString("hex")}$${derived.toString("hex")}`;
  }

  private async verifyPassword(password: string, encoded: string): Promise<boolean> {
    const [algorithm, cost, blockSize, parallelization, saltHex, hashHex] = encoded.split("$");
    if (
      algorithm !== "scrypt" ||
      Number(cost) !== PASSWORD_COST ||
      blockSize !== "8" ||
      parallelization !== "1" ||
      !/^[a-f0-9]{32}$/.test(saltHex ?? "") ||
      !/^[a-f0-9]{128}$/.test(hashHex ?? "")
    ) return false;

    const expected = Buffer.from(hashHex, "hex");
    const actual = (await scrypt(password, Buffer.from(saltHex, "hex"), expected.length, {
      N: PASSWORD_COST,
      r: 8,
      p: 1,
      maxmem: 64 * 1024 * 1024,
    })) as Buffer;
    return timingSafeEqual(actual, expected);
  }

  async registerCustomer(emailInput: string, password: string, ip: string, userAgent?: string, displayNameInput?: string) {
    const email = emailInput.trim().toLowerCase();
    const displayName = (displayNameInput?.trim() || email.split("@")[0]).slice(0, 120);
    if (!displayName) throw new BadRequestException("A display name is required.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new BadRequestException("A valid email address is required.");
    }
    if (password.length < 12 || password.length > 128) {
      throw new BadRequestException("Password must be between 12 and 128 characters.");
    }

    const passwordHash = await this.hashPassword(password);
    const created = await this.database.query<{ id: string }>(
      `WITH inserted AS (
         INSERT INTO users (email, password_hash, display_name, status)
         VALUES ($1, $2, $3, 'active')
         ON CONFLICT DO NOTHING
         RETURNING id
       ), assigned AS (
         INSERT INTO user_roles (user_id, role_id)
         SELECT inserted.id, roles.id
         FROM inserted CROSS JOIN roles
         WHERE roles.code = 'customer'
         RETURNING user_id
       )
       SELECT inserted.id FROM inserted JOIN assigned ON assigned.user_id = inserted.id`,
      [email, passwordHash, displayName],
    );

    if (!created.rows[0]) {
      throw new ConflictException("An account with this email may already exist.");
    }

    await this.database.query(
      `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type, metadata)
       VALUES ($1, $1, 'customer.registered', 'user', $1, 'customer.registered', jsonb_build_object('channel', 'email'))`,
      [created.rows[0].id],
    );

    const session = await this.createSession(created.rows[0].id, ip, userAgent);
    const user = await this.getUserById(created.rows[0].id);
    return { user, sessionToken: session.token, expiresAt: session.expiresAt };
  }

  async login(emailInput: string, password: string, ip: string, userAgent?: string) {
    const email = emailInput.trim().toLowerCase();
    const rateKey = this.sha256(`login:${email}:${ip}`);
    const rate = await this.database.query<{ attempts: number }>(
      `INSERT INTO auth_rate_limits (key_hash, window_started_at, attempts)
       VALUES ($1, now(), 1)
       ON CONFLICT (key_hash) DO UPDATE SET
         attempts = CASE
           WHEN auth_rate_limits.window_started_at < now() - interval '15 minutes' THEN 1
           ELSE auth_rate_limits.attempts + 1
         END,
         window_started_at = CASE
           WHEN auth_rate_limits.window_started_at < now() - interval '15 minutes' THEN now()
           ELSE auth_rate_limits.window_started_at
         END
       RETURNING attempts`,
      [rateKey],
    );
    if (Number(rate.rows[0]?.attempts ?? 0) > 10) {
      throw new HttpException("Too many sign-in attempts. Try again later.", HttpStatus.TOO_MANY_REQUESTS);
    }

    const result = await this.database.query<UserRecord>(
      "SELECT id, email, password_hash, status FROM users WHERE email = $1 LIMIT 1",
      [email],
    );
    const account = result.rows[0];
    const valid = account
      ? await this.verifyPassword(password, account.password_hash)
      : await this.verifyPassword(password, `scrypt$${PASSWORD_COST}$8$1$00000000000000000000000000000000$${"0".repeat(128)}`).catch(() => false);

    if (!account || !valid || account.status !== "active") {
      await this.database.query(
        `INSERT INTO audit_logs (action, entity_type, event_type, metadata)
         VALUES ('auth.login_failed', 'user', 'auth.login_failed', jsonb_build_object('email_hash', $1))`,
        [this.sha256(email)],
      );
      throw new UnauthorizedException("Invalid email or password.");
    }

    await this.database.query("DELETE FROM auth_rate_limits WHERE key_hash = $1", [rateKey]);
    const session = await this.createSession(account.id, ip, userAgent);
    await this.database.query(
      `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type)
       VALUES ($1, $1, 'auth.login_succeeded', 'user', $1, 'auth.login_succeeded')`,
      [account.id],
    );
    return {
      user: await this.getUserById(account.id),
      sessionToken: session.token,
      expiresAt: session.expiresAt,
    };
  }

  private async createSession(userId: string, ip: string, userAgent?: string) {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await this.database.query(
      `INSERT INTO sessions (user_id, token_hash, expires_at, ip_hash, user_agent)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, this.sha256(token), expiresAt, this.sha256(ip), userAgent?.slice(0, 500) ?? null],
    );
    return { token, expiresAt: expiresAt.toISOString() };
  }

  async getUserBySession(token?: string): Promise<PublicUser | null> {
    if (!token || token.length > 128) return null;
    const result = await this.database.query<{ id: string; mfa_verified_at: Date | null }>(
      `SELECT users.id, sessions.mfa_verified_at
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = $1
         AND sessions.revoked_at IS NULL
         AND sessions.expires_at > now()
         AND users.status = 'active'
       LIMIT 1`,
      [this.sha256(token)],
    );
    if (!result.rows[0]) return null;
    await this.database.query(
      "UPDATE sessions SET last_seen_at = now() WHERE token_hash = $1",
      [this.sha256(token)],
    );
    const user = await this.getUserById(result.rows[0].id);
    user.adminMfaVerifiedAt = result.rows[0].mfa_verified_at?.toISOString() ?? null;
    return user;
  }

  async logout(token?: string) {
    if (!token || token.length > 128) return;
    const tokenHash = this.sha256(token);
    await this.database.query(
      `WITH revoked AS (
         UPDATE sessions
         SET revoked_at = now()
         WHERE token_hash = $1 AND revoked_at IS NULL
         RETURNING user_id
       )
       INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type)
       SELECT user_id, user_id, 'auth.logout', 'user', user_id::text, 'auth.logout'
       FROM revoked`,
      [tokenHash],
    );
  }

  private async getUserById(id: string): Promise<PublicUser> {
    const result = await this.database.query<{
      id: string; email: string; status: string; email_verified_at: Date | null; roles: string[];
    }>(
      `SELECT users.id, users.email, users.status, users.email_verified_at,
              COALESCE(array_agg(roles.code) FILTER (WHERE roles.code IS NOT NULL), '{}') AS roles
       FROM users
       LEFT JOIN user_roles ON user_roles.user_id = users.id
       LEFT JOIN roles ON roles.id = user_roles.role_id
       WHERE users.id = $1
       GROUP BY users.id`,
      [id],
    );
    const user = result.rows[0];
    return {
      id: user.id,
      email: user.email,
      status: user.status,
      emailVerified: Boolean(user.email_verified_at),
      roles: user.roles,
    };
  }
}
