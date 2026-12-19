import { Injectable, ServiceUnavailableException, TooManyRequestsException } from "@nestjs/common";
import { createHmac, randomInt, randomUUID } from "node:crypto";
import { DatabaseService } from "../database/database.service";

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

export type OtpChannel = "sms" | "email";
export type OtpPurpose = "login" | "registration" | "phone_verification" | "email_verification";

export interface OtpDeliveryMessage {
  destination: string;
  channel: OtpChannel;
  code: string;
  expiresAt: Date;
}

/** Implement this port with a verified SMS/email provider before enabling customer OTP routes. */
export abstract class OtpDeliveryPort {
  abstract send(message: OtpDeliveryMessage): Promise<void>;
}

/** Safe default: authentication fails closed until a real delivery provider is configured. */
@Injectable()
export class UnconfiguredOtpDelivery extends OtpDeliveryPort {
  async send(_message: OtpDeliveryMessage): Promise<void> {
    throw new ServiceUnavailableException("OTP delivery provider is not configured");
  }
}

export interface CreatedOtpChallenge {
  challengeId: string;
  expiresAt: Date;
}

@Injectable()
export class OtpChallengeService {
  constructor(
    private readonly database: DatabaseService,
    private readonly delivery: OtpDeliveryPort,
  ) {}

  async createChallenge(
    destination: string,
    channel: OtpChannel,
    purpose: OtpPurpose,
  ): Promise<CreatedOtpChallenge> {
    if (!this.database.configured) {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }
    const normalizedDestination = this.normalizeDestination(destination, channel);
    if (!normalizedDestination || !this.isChannelPurposeAllowed(channel, purpose)) {
      throw new TypeError("Invalid OTP destination, channel, or purpose");
    }

    const pepper = this.getPepper();
    await this.consumeSendAllowance(pepper, normalizedDestination, channel);
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const challengeId = randomUUID();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    const digest = this.digest(pepper, challengeId, normalizedDestination, purpose, code);

    try {
      await this.database.query(
        `INSERT INTO auth_otp_challenges
          (id, destination, channel, purpose, code_digest, max_attempts, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [challengeId, normalizedDestination, channel, purpose, digest, OTP_MAX_ATTEMPTS, expiresAt],
      );
    } catch {
      throw new ServiceUnavailableException("Unable to create OTP challenge");
    }

    try {
      await this.delivery.send({
        destination: normalizedDestination,
        channel,
        code,
        expiresAt,
      });
    } catch {
      // A failed delivery must never leave a usable, undisclosed challenge behind.
      try {
        await this.database.query(
          "UPDATE auth_otp_challenges SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL",
          [challengeId],
        );
      } catch {
        // The challenge still expires after five minutes; never expose the code as a fallback.
      }
      throw new ServiceUnavailableException("OTP delivery failed");
    }

    return { challengeId, expiresAt };
  }

  async verifyChallenge(
    challengeId: string,
    destination: string,
    channel: OtpChannel,
    purpose: OtpPurpose,
    code: string,
  ): Promise<boolean> {
    if (!this.database.configured) {
      throw new ServiceUnavailableException("Authentication storage unavailable");
    }
    const normalizedDestination = this.normalizeDestination(destination, channel);
    if (
      !normalizedDestination ||
      !this.isChannelPurposeAllowed(channel, purpose) ||
      !/^[0-9]{6}$/.test(code) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(challengeId)
    ) {
      return false;
    }

    const digest = this.digest(this.getPepper(), challengeId, normalizedDestination, purpose, code);
    try {
      // One row-locking UPDATE makes attempt increments and one-time consumption atomic.
      const result = await this.database.query(
        `WITH candidate AS (
           SELECT id, code_digest
             FROM auth_otp_challenges
            WHERE id = $1
              AND destination = $2
              AND channel = $3
              AND purpose = $4
              AND consumed_at IS NULL
              AND expires_at > now()
              AND attempts < max_attempts
            FOR UPDATE
         )
         UPDATE auth_otp_challenges AS challenge
            SET attempts = CASE WHEN candidate.code_digest = $5 THEN challenge.attempts
                                ELSE challenge.attempts + 1 END,
                consumed_at = CASE WHEN candidate.code_digest = $5 THEN now()
                                   ELSE challenge.consumed_at END
           FROM candidate
          WHERE challenge.id = candidate.id
         RETURNING (candidate.code_digest = $5) AS verified`,
        [challengeId, normalizedDestination, channel, purpose, digest],
      );
      return result.rows[0]?.verified === true;
    } catch {
      throw new ServiceUnavailableException("OTP verification unavailable");
    }
  }


  private async consumeSendAllowance(
    pepper: string,
    destination: string,
    channel: OtpChannel,
  ): Promise<void> {
    const destinationDigest = createHmac("sha256", pepper)
      .update(["otp-send-limit", channel, destination].join(":"), "utf8")
      .digest();
    try {
      const result = await this.database.query(
        `INSERT INTO auth_otp_request_limits
          (destination_digest, window_started_at, request_count, updated_at)
         VALUES ($1, now(), 1, now())
         ON CONFLICT (destination_digest) DO UPDATE
           SET request_count = CASE
                 WHEN auth_otp_request_limits.window_started_at <= now() - interval '15 minutes' THEN 1
                 ELSE auth_otp_request_limits.request_count + 1
               END,
               window_started_at = CASE
                 WHEN auth_otp_request_limits.window_started_at <= now() - interval '15 minutes' THEN now()
                 ELSE auth_otp_request_limits.window_started_at
               END,
               blocked_until = CASE
                 WHEN auth_otp_request_limits.window_started_at <= now() - interval '15 minutes' THEN NULL
                 WHEN auth_otp_request_limits.request_count + 1 >= 6
                   THEN auth_otp_request_limits.window_started_at + interval '15 minutes'
                 ELSE auth_otp_request_limits.blocked_until
               END,
               updated_at = now()
         RETURNING request_count <= 5
           AND (blocked_until IS NULL OR blocked_until <= now()) AS allowed`,
        [destinationDigest],
      );
      if (result.rows[0]?.allowed !== true) {
        throw new TooManyRequestsException("OTP request limit reached; try again later");
      }
    } catch (error) {
      if (error instanceof TooManyRequestsException) throw error;
      throw new ServiceUnavailableException("OTP rate-limit storage unavailable");
    }
  }

  private getPepper(): string {
    const pepper = process.env.OTP_PEPPER;
    if (!pepper || Buffer.byteLength(pepper, "utf8") < 32) {
      throw new ServiceUnavailableException("OTP security configuration is unavailable");
    }
    return pepper;
  }

  private digest(
    pepper: string,
    challengeId: string,
    destination: string,
    purpose: OtpPurpose,
    code: string,
  ): Buffer {
    return createHmac("sha256", pepper)
      .update([challengeId, destination, purpose, code].join(":"), "utf8")
      .digest();
  }

  private normalizeDestination(destination: string, channel: OtpChannel): string | null {
    const value = destination.trim();
    if (channel === "sms") {
      return /^\+[1-9][0-9]{7,14}$/.test(value) ? value : null;
    }
    if (channel === "email") {
      if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
      return value.toLowerCase();
    }
    return null;
  }

  private isChannelPurposeAllowed(channel: OtpChannel, purpose: OtpPurpose): boolean {
    if (channel === "sms") return purpose === "login" || purpose === "registration" || purpose === "phone_verification";
    if (channel === "email") return purpose === "login" || purpose === "registration" || purpose === "email_verification";
    return false;
  }
}
