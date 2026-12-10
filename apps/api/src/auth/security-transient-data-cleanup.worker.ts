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
    if (process.env.SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED !== "true") return;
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
      if (!locked) return { locked: false, authAttemptsDeleted: 0, kundliQuotaRowsDeleted: 0 };

      // The login throttling window and lockout are both 15 minutes. Delete
      // only after the later applicable expiry has passed.
      const attempts = await client.query(
        `DELETE FROM auth_login_attempts
         WHERE ctid IN (
           SELECT ctid FROM auth_login_attempts
           WHERE (locked_until IS NOT NULL AND locked_until <= now())
              OR (locked_until IS NULL AND window_started_at <= now() - interval '15 minutes')
           ORDER BY updated_at ASC
           FOR UPDATE SKIP LOCKED
           LIMIT 500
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
           FOR UPDATE SKIP LOCKED
           LIMIT 500
         )`,
      );
      return {
        locked: true,
        authAttemptsDeleted: attempts.rowCount ?? 0,
        kundliQuotaRowsDeleted: quotas.rowCount ?? 0,
      };
    } finally {
      if (locked) await client.query("SELECT pg_advisory_unlock(73190422)");
      client.release();
    }
  }
}
