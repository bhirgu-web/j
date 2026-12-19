import { Injectable, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { DatabaseService } from "../database/database.service";

const DEFAULT_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const MAX_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

export interface IssuedSession {
  token: string;
  expiresAt: Date;
}

@Injectable()
export class AuthSessionService {
  constructor(private readonly database: DatabaseService) {}

  async issue(userId: string, ttlMs = DEFAULT_SESSION_TTL_MS): Promise<IssuedSession> {
    if (!this.database.configured) {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }
    if (!Number.isSafeInteger(ttlMs) || ttlMs < 60_000 || ttlMs > MAX_SESSION_TTL_MS) {
      throw new RangeError("Session lifetime must be between one minute and thirty days");
    }

    const token = randomBytes(32).toString("base64url");
    const digest = createHash("sha256").update(token, "utf8").digest();
    const expiresAt = new Date(Date.now() + ttlMs);

    let result;
    try {
      result = await this.database.query(
        `INSERT INTO auth_sessions (user_id, token_digest, expires_at)
         SELECT id, $2, $3
           FROM users
          WHERE id = $1 AND status = 'active'
         RETURNING id`,
        [userId, digest, expiresAt],
      );
    } catch {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }

    if (result.rowCount !== 1) {
      throw new UnauthorizedException("Active user account required");
    }

    // The raw token is returned once for secure HttpOnly cookie issuance; only its digest is stored.
    return { token, expiresAt };
  }

  async revoke(token: string): Promise<void> {
    if (!this.database.configured) {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }
    if (!/^[A-Za-z0-9_-]{43}$/.test(token) || Buffer.from(token, "base64url").length !== 32) {
      return;
    }
    const digest = createHash("sha256").update(token, "utf8").digest();
    try {
      await this.database.query(
        `UPDATE auth_sessions
            SET revoked_at = now()
          WHERE token_digest = $1 AND revoked_at IS NULL`,
        [digest],
      );
    } catch {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }
  }
}
