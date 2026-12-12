import { Injectable } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { DatabaseService } from "../database/database.service";

const TOKEN_TTL_MINUTES = 30;

@Injectable()
export class EmailVerificationService {
  constructor(private readonly database: DatabaseService) {}

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  /**
   * Issues a short-lived token for an active account whose email is still
   * unverified. The caller must hand the raw token only to a trusted mailer;
   * it must never return it in an HTTP response or log it.
   *
   * A one-minute per-account cooldown and a partial unique index prevent
   * repeated or concurrent active-token issuance.
   */
  async issue(userId: string, email: string): Promise<string | null> {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = this.hashToken(token);
    const result = await this.database.query<{ id: string }>(
      `WITH eligible AS (
         SELECT id
         FROM users
         WHERE id = $1
           AND lower(email) = lower($2)
           AND status = 'active'
           AND email_verified_at IS NULL
           AND NOT EXISTS (
             SELECT 1 FROM email_verification_tokens
             WHERE user_id = $1
               AND created_at > now() - interval '1 minute'
           )
       ), revoked AS (
         UPDATE email_verification_tokens
         SET consumed_at = now()
         WHERE user_id = $1
           AND consumed_at IS NULL
           AND EXISTS (SELECT 1 FROM eligible)
         RETURNING id
       ), inserted AS (
         INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
         SELECT eligible.id, $3, now() + ($4::int * interval '1 minute')
         FROM eligible
         WHERE (SELECT count(*) FROM revoked) >= 0
         ON CONFLICT (user_id) WHERE consumed_at IS NULL DO NOTHING
         RETURNING id
       )
       SELECT id FROM inserted`,
      [userId, email, tokenHash, TOKEN_TTL_MINUTES],
    );
    return result.rows[0] ? token : null;
  }

  /**
   * Atomically consumes an unexpired token and marks its active account
   * verified. Only the token hash is looked up; raw tokens are never stored.
   */
  async verify(token: string): Promise<boolean> {
    if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return false;
    const result = await this.database.query<{ id: string }>(
      `WITH consumed AS (
         UPDATE email_verification_tokens
         SET consumed_at = now()
         WHERE token_hash = $1
           AND consumed_at IS NULL
           AND expires_at > now()
         RETURNING user_id
       ), verified AS (
         UPDATE users
         SET email_verified_at = COALESCE(email_verified_at, now())
         FROM consumed
         WHERE users.id = consumed.user_id
           AND users.status = 'active'
         RETURNING users.id
       )
       SELECT id FROM verified`,
      [this.hashToken(token)],
    );
    return Boolean(result.rows[0]);
  }
}
