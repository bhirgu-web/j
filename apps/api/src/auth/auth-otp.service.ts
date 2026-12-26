import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { createHmac, randomInt } from "node:crypto";
import { DatabaseService } from "../database/database.service";

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_CHALLENGES_PER_WINDOW = 3;
const SEND_WINDOW_SQL = `WITH recent AS MATERIALIZED (
  SELECT count(*)::int AS total
    FROM auth_otp_challenges
   WHERE destination = $2
     AND created_at > now() - interval '10 minutes'
), inserted AS (
  INSERT INTO auth_otp_challenges
    (user_id, destination, channel, purpose, code_digest, max_attempts, expires_at)
  SELECT $1, $2, $3, $4, $5, $6, $7
    FROM recent
   WHERE total < $8
  RETURNING id, expires_at
)
SELECT id, expires_at FROM inserted`;

export type OtpChannel = "sms" | "email";
export type OtpPurpose = "login" | "registration" | "phone_verification" | "email_verification";

export interface OtpDeliveryPort {
  send(input: {
    destination: string;
    channel: OtpChannel;
    code: string;
    purpose: OtpPurpose;
  }): Promise<void>;
}

export interface OtpChallengeInput {
  destination: string;
  channel: OtpChannel;
  purpose: OtpPurpose;
  /** Server-resolved user ID for existing-account flows; null for pre-account registration. */
  userId?: string | null;
}

export interface OtpVerificationContext {
  destination: string;
  channel: OtpChannel;
  purpose: OtpPurpose;
  /** Must be resolved by trusted server code, never accepted directly from a client. */
  userId?: string | null;
}

@Injectable()
export class AuthOtpService {
  constructor(
    private readonly database: DatabaseService,
    private readonly delivery: OtpDeliveryPort,
  ) {}

  private normalizeDestination(destination: unknown, channel: OtpChannel): string | null {
    if (typeof destination !== "string") return null;
    const value = destination.trim();
    if (!value || value.length > 254) return null;

    if (channel === "sms") {
      return /^\+[1-9][0-9]{7,14}$/.test(value) ? value : null;
    }

    if (channel === "email") {
      const normalized = value.toLowerCase();
      if (normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        return null;
      }
      return normalized;
    }

    return null;
  }

  private digest(code: string): Buffer {
    const pepper = process.env.OTP_PEPPER;
    if (!pepper || Buffer.byteLength(pepper, "utf8") < 32) {
      throw new ServiceUnavailableException("OTP security configuration unavailable");
    }
    return createHmac("sha256", pepper).update(code, "utf8").digest();
  }

  async createChallenge(input: OtpChallengeInput): Promise<{ challengeId: string; expiresAt: Date }> {
    if (!this.database.configured) {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }
    if (
      !input ||
      !["sms", "email"].includes(input.channel) ||
      !["login", "registration", "phone_verification", "email_verification"].includes(input.purpose) ||
      (input.purpose === "phone_verification" && input.channel !== "sms") ||
      (input.purpose === "email_verification" && input.channel !== "email")
    ) {
      throw new UnauthorizedException("Invalid OTP challenge request");
    }
    const destination = this.normalizeDestination(input.destination, input.channel);
    const userId = input.userId ?? null;
    if (
      !destination ||
      (input.purpose !== "registration" && (typeof userId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId))) ||
      (userId !== null && (typeof userId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)))
    ) {
      throw new UnauthorizedException("Invalid OTP challenge request");
    }

    const code = String(randomInt(100_000, 1_000_000));
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    const codeDigest = this.digest(code);

    let result;
    try {
      result = await this.database.transaction(async (client) => {
        // A separate statement is essential: after waiting for the lock, the
        // next READ COMMITTED statement must see previously committed inserts.
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [destination]);
        return client.query(
          SEND_WINDOW_SQL,
          [userId, destination, input.channel, input.purpose, codeDigest, MAX_ATTEMPTS, expiresAt, MAX_CHALLENGES_PER_WINDOW],
        );
      });
    } catch {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }
    const row = result.rows[0];
    if (!row) {
      throw new HttpException("OTP request limit reached; try again later", HttpStatus.TOO_MANY_REQUESTS);
    }

    try {
      await this.delivery.send({ destination, channel: input.channel, code, purpose: input.purpose });
    } catch {
      try {
        await this.database.query(
          "UPDATE auth_otp_challenges SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL",
          [row.id],
        );
      } catch {
        // The challenge still expires after five minutes; never log or expose the code.
      }
      throw new ServiceUnavailableException("OTP delivery is unavailable");
    }

    return { challengeId: row.id, expiresAt: new Date(row.expires_at) };
  }

  async verifyChallenge(
    challengeId: string,
    code: string,
    context: OtpVerificationContext,
  ): Promise<void> {
    if (!this.database.configured) {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }
    if (
      !/^[0-9]{6}$/.test(code) ||
      !/^[0-9a-f-]{36}$/i.test(challengeId) ||
      !context ||
      !["sms", "email"].includes(context.channel) ||
      !["login", "registration", "phone_verification", "email_verification"].includes(context.purpose) ||
      (context.purpose === "phone_verification" && context.channel !== "sms") ||
      (context.purpose === "email_verification" && context.channel !== "email")
    ) {
      throw new UnauthorizedException("Invalid or expired OTP");
    }
    const destination = this.normalizeDestination(context.destination, context.channel);
    if (!destination) throw new UnauthorizedException("Invalid or expired OTP");
    const userId = context.userId ?? null;
    if (userId !== null && !/^[0-9a-f-]{36}$/i.test(userId)) {
      throw new UnauthorizedException("Invalid or expired OTP");
    }

    const codeDigest = this.digest(code);
    let result;
    try {
      result = await this.database.query(
        `UPDATE auth_otp_challenges
            SET attempts = CASE WHEN code_digest = $2 THEN attempts ELSE attempts + 1 END,
                consumed_at = CASE WHEN code_digest = $2 THEN now() ELSE consumed_at END
          WHERE id = $1
            AND destination = $3
            AND channel = $4
            AND purpose = $5
            AND user_id IS NOT DISTINCT FROM $6::uuid
            AND consumed_at IS NULL
            AND expires_at > now()
            AND attempts < max_attempts
        RETURNING (code_digest = $2) AS matched`,
        [challengeId, codeDigest, destination, context.channel, context.purpose, userId],
      );
    } catch {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }
    if (result.rows[0]?.matched !== true) {
      throw new UnauthorizedException("Invalid or expired OTP");
    }
  }
}
