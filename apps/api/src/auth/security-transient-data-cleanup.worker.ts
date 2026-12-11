import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

/**
 * Removes only expired, operational throttling state. Security event history
 * is deliberately excluded and requires a separately approved retention policy.
 */
@Injectable()
export class SecurityTransientDataCleanupWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(private readonly database: DatabaseService) {}

  onModuleInit() {
    // OTP metadata was previously pruned on OTP traffic, so its cleanup must
    // remain active even when the additional security cleanup is opt-in.
    this.timer = setInterval(() => { void this.runSafely(); }, 60 * 60 * 1000);
    this.timer.unref?.();
    void this.runSafely();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async runSafely() {
    if (this.running) return;
    this.running = true;
    try {
      await this.cleanupExpiredRows();
    } catch (error) {
      console.error("Security transient data cleanup cycle failed", error);
    } finally {
      this.running = false;
    }
  }

  async cleanupExpiredRows() {
    const client = await this.database.getPool().connect();
    let locked = false;
    try {
      const lock = await client.query<{ locked: boolean }>(
        "SELECT pg_try_advisory_lock(73190422) AS locked",
      );
      locked = lock.rows[0]?.locked === true;
      if (!locked) {
        return {
          locked: false,
          expiredSessionsDeleted: 0,
          authAttemptsDeleted: 0,
          kundliQuotaRowsDeleted: 0,
          customerOtpChallengesDeleted: 0,
          customerOtpRateLimitsDeleted: 0,
          panditOtpChallengesDeleted: 0,
          panditOtpRateLimitsDeleted: 0,
        };
      }

      const expiredSessions = await client.query(
        "DELETE FROM auth_sessions WHERE ctid IN (SELECT ctid FROM auth_sessions WHERE expires_at <= now() ORDER BY expires_at ASC LIMIT 500 FOR UPDATE SKIP LOCKED)",
      );
      const expiredSessionsDeleted = expiredSessions.rowCount ?? 0;

      let authAttemptsDeleted = 0;
      let kundliQuotaRowsDeleted = 0;
      if (process.env.SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED === "true") {
        // The login throttling window and lockout are both 15 minutes. Delete
        // only after the later applicable expiry has passed.
        const attempts = await client.query(
          `DELETE FROM auth_login_attempts
           WHERE ctid IN (
             SELECT ctid FROM auth_login_attempts
             WHERE (locked_until IS NOT NULL AND locked_until <= now())
                OR (locked_until IS NULL AND window_started_at <= now() - interval '15 minutes')
             ORDER BY updated_at ASC
             LIMIT 500
             FOR UPDATE SKIP LOCKED
           )`,
        );
        // Removing a quota row before its fixed window expires would reset the
        // customer's counter. Expired rows are therefore the only eligible rows.
        const quotas = await client.query(
          `DELETE FROM kundli_preview_rate_limits
           WHERE ctid IN (
             SELECT ctid FROM kundli_preview_rate_limits
             WHERE window_started_at <= now() - interval '15 minutes'
             ORDER BY window_started_at ASC
             LIMIT 500
             FOR UPDATE SKIP LOCKED
           )`,
        );
        authAttemptsDeleted = attempts.rowCount ?? 0;
        kundliQuotaRowsDeleted = quotas.rowCount ?? 0;
      }

      // OTP state retains its existing 24-hour operational grace period.
      // Bounded batches keep the hourly worker from monopolising the database.
      const customerChallenges = await client.query(
        `DELETE FROM customer_otp_challenges
         WHERE ctid IN (
           SELECT ctid FROM customer_otp_challenges
           WHERE created_at < now() - interval '24 hours'
           ORDER BY created_at ASC
           LIMIT 500
           FOR UPDATE SKIP LOCKED
         )`,
      );
      const customerRateLimits = await client.query(
        `DELETE FROM customer_otp_rate_limits
         WHERE ctid IN (
           SELECT ctid FROM customer_otp_rate_limits
           WHERE updated_at < now() - interval '24 hours'
           ORDER BY updated_at ASC
           LIMIT 500
           FOR UPDATE SKIP LOCKED
         )`,
      );
      const panditChallenges = await client.query(
        `DELETE FROM pandit_otp_challenges
         WHERE ctid IN (
           SELECT ctid FROM pandit_otp_challenges
           WHERE created_at < now() - interval '24 hours'
           ORDER BY created_at ASC
           LIMIT 500
           FOR UPDATE SKIP LOCKED
         )`,
      );
      const panditRateLimits = await client.query(
        `DELETE FROM pandit_otp_rate_limits
         WHERE ctid IN (
           SELECT ctid FROM pandit_otp_rate_limits
           WHERE updated_at < now() - interval '24 hours'
           ORDER BY updated_at ASC
           LIMIT 500
           FOR UPDATE SKIP LOCKED
         )`,
      );

      return {
        locked: true,
        expiredSessionsDeleted,
        authAttemptsDeleted,
        kundliQuotaRowsDeleted,
        customerOtpChallengesDeleted: customerChallenges.rowCount ?? 0,
        customerOtpRateLimitsDeleted: customerRateLimits.rowCount ?? 0,
        panditOtpChallengesDeleted: panditChallenges.rowCount ?? 0,
        panditOtpRateLimitsDeleted: panditRateLimits.rowCount ?? 0,
      };
    } finally {
      if (locked) await client.query("SELECT pg_advisory_unlock(73190422)");
      client.release();
    }
  }
}
