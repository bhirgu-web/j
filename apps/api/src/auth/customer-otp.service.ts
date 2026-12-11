import { BadRequestException, Injectable, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import { AuthService } from "./auth.service";

const MAX_PHONE_REQUESTS_PER_HOUR = 5;
const MAX_IP_REQUESTS_PER_HOUR = 20;

export function canSignInAsCustomer(status: string, roles: string[]): boolean {
  return status === "active" && roles.length === 1 && roles[0] === "customer";
}

export function isOtpVerificationRateLimited(windowStartedAt: Date, attempts: number, now = Date.now()): boolean {
  return Number(attempts) >= 5 && new Date(windowStartedAt).getTime() > now - 60 * 60 * 1000;
}

@Injectable()
export class CustomerOtpService {
  constructor(private readonly database: DatabaseService, private readonly auth: AuthService) {}

  private get secret(): string {
    const value = process.env.OTP_HASH_SECRET || process.env.AUTH_TOKEN_SECRET;
    if (!value || value.length < 32) throw new ServiceUnavailableException("OTP security is not configured.");
    return value;
  }

  private normalizePhone(input: unknown): string {
    if (typeof input !== "string") throw new BadRequestException("Valid Indian mobile number is required.");
    const digits = input.replace(/[\s()-]/g, "").replace(/^\+/, "");
    const national = digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
    if (!/^[6-9][0-9]{9}$/.test(national)) throw new BadRequestException("Enter a valid 10-digit Indian mobile number.");
    return `+91${national}`;
  }

  private keyedHash(value: string): string {
    return createHmac("sha256", this.secret).update(value).digest("hex");
  }

  private devOtpEnabled(): boolean {
    return process.env.APP_ENV === "staging" && process.env.OTP_DEV_MODE === "true" && process.env.RENDER_SERVICE_NAME === "kpfj-staging-api-qxli";
  }

  private async sendWithMsg91(phone: string, otp: string): Promise<boolean> {
    if (this.devOtpEnabled()) return true;
    const authKey = process.env.MSG91_AUTH_KEY;
    const templateId = process.env.MSG91_OTP_TEMPLATE_ID;
    if (!authKey || !templateId) throw new ServiceUnavailableException("OTP delivery is not configured yet. Please try again later.");
    const url = new URL("https://control.msg91.com/api/v5/otp");
    url.searchParams.set("template_id", templateId);
    url.searchParams.set("mobile", phone.replace("+", ""));
    url.searchParams.set("otp", otp);
    url.searchParams.set("otp_length", "6");
    url.searchParams.set("otp_expiry", "5");
    url.searchParams.set("realTimeResponse", "1");
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { authkey: authKey, "content-type": "application/json" },
        body: JSON.stringify({}),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new ServiceUnavailableException("OTP delivery is temporarily unavailable.");
    }
    const payload = await response.json().catch(() => ({})) as { type?: string; message?: string };
    if (!response.ok || payload.type !== "success") {
      throw new ServiceUnavailableException("OTP could not be delivered. Please try again later.");
    }
    return false;
  }

  async requestOtp(phoneInput: unknown, ip: string): Promise<{ success: true; message: string; expiresInSeconds: number; resendAfterSeconds: number; devOtp?: string }> {
    const phone = this.normalizePhone(phoneInput);
    const ipHash = this.keyedHash(ip || "unknown");
    const phoneRateKey = this.keyedHash(`phone:${phone}`);
    const ipRateKey = this.keyedHash(`ip:${ip || "unknown"}`);
    const client = await this.database.getPool().connect();
    let challengeId: string | undefined;
    let lockAcquired = false;
    let transactionOpen = false;
    try {
      await client.query("SELECT pg_advisory_lock(hashtext($1))", [`customer-otp:${phone}`]);
      lockAcquired = true;
      await client.query("BEGIN");
      transactionOpen = true;
      const latest = await client.query<{ resend_after: Date }>(
        "SELECT resend_after FROM customer_otp_challenges WHERE phone_e164=$1 ORDER BY created_at DESC LIMIT 1",
        [phone],
      );
      if (latest.rows[0] && new Date(latest.rows[0].resend_after).getTime() > Date.now()) {
        throw new BadRequestException("Please wait before requesting another OTP.");
      }
      for (const [key, limit] of [[phoneRateKey, MAX_PHONE_REQUESTS_PER_HOUR], [ipRateKey, MAX_IP_REQUESTS_PER_HOUR]] as const) {
        const rate = await client.query<{ request_count: number }>(
          `INSERT INTO customer_otp_rate_limits(rate_key,window_started_at,request_count,updated_at)
           VALUES($1,now(),1,now())
           ON CONFLICT(rate_key) DO UPDATE SET
             request_count=CASE WHEN customer_otp_rate_limits.window_started_at < now()-interval '1 hour' THEN 1 ELSE customer_otp_rate_limits.request_count+1 END,
             window_started_at=CASE WHEN customer_otp_rate_limits.window_started_at < now()-interval '1 hour' THEN now() ELSE customer_otp_rate_limits.window_started_at END,
             updated_at=now()
           RETURNING request_count`,
          [key],
        );
        if (Number(rate.rows[0]?.request_count ?? 0) > limit) throw new BadRequestException("Too many OTP requests. Please try again later.");
      }
      const otp = String(randomInt(100000, 1000000));
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO customer_otp_challenges(phone_e164,otp_hash,expires_at,resend_after,request_ip_hash)
         VALUES($1,$2,now()+interval '5 minutes',now()+interval '60 seconds',$3) RETURNING id`,
        [phone, this.keyedHash(`${phone}:${otp}`), ipHash],
      );
      challengeId = inserted.rows[0].id;
      await client.query("COMMIT");
      transactionOpen = false;
      const devOtp = await this.sendWithMsg91(phone, otp);
      return { success: true, message: devOtp ? "Staging development OTP generated." : "If this number can receive SMS, an OTP has been sent.", expiresInSeconds: 300, resendAfterSeconds: 60, ...(devOtp ? { devOtp: otp } : {}) };
    } catch (error) {
      if (transactionOpen) await client.query("ROLLBACK").catch(() => undefined);
      if (challengeId) await this.database.query("DELETE FROM customer_otp_challenges WHERE id=$1 AND consumed_at IS NULL", [challengeId]).catch(() => undefined);
      throw error;
    } finally {
      if (lockAcquired) await client.query("SELECT pg_advisory_unlock(hashtext($1))", [`customer-otp:${phone}`]).catch(() => undefined);
      client.release();
    }
  }

  async verifyOtp(phoneInput: unknown, otpInput: unknown): Promise<{ success: true; accessToken: string; expiresAt: string; user: { id: string; phoneNumber: string; displayName: string } }> {
    const phone = this.normalizePhone(phoneInput);
    if (typeof otpInput !== "string" || !/^\d{6}$/.test(otpInput)) throw new BadRequestException("Enter the 6-digit OTP.");
    const client = await this.database.getPool().connect();
    let userId: string | undefined;
    let lockAcquired = false;
    let transactionOpen = false;
    try {
      // Serialize verification with OTP issuance for this phone number. If a
      // resend is in flight, verification must inspect the newest committed challenge.
      await client.query("SELECT pg_advisory_lock(hashtext($1))", [`customer-otp:${phone}`]);
      lockAcquired = true;
      await client.query("BEGIN");
      transactionOpen = true;
      const verificationRateKey = this.keyedHash(`verify:${phone}`);
      const verificationRate = await client.query<{ window_started_at: Date; request_count: number }>(
        "SELECT window_started_at,request_count FROM customer_otp_rate_limits WHERE rate_key=$1 FOR UPDATE",
        [verificationRateKey],
      );
      if (verificationRate.rows[0] && isOtpVerificationRateLimited(verificationRate.rows[0].window_started_at, verificationRate.rows[0].request_count)) {
        throw new UnauthorizedException("Too many incorrect OTP attempts. Try again after one hour.");
      }
      const challenge = await client.query<{ id: string; otp_hash: string; expires_at: Date; attempts: number }>(
        `SELECT id,otp_hash,expires_at,attempts FROM customer_otp_challenges
         WHERE phone_e164=$1 AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        [phone],
      );
      const row = challenge.rows[0];
      if (!row || new Date(row.expires_at).getTime() <= Date.now() || Number(row.attempts) >= 5) {
        throw new UnauthorizedException("OTP is invalid or expired. Request a new OTP.");
      }
      const expected = Buffer.from(row.otp_hash, "hex");
      const actual = Buffer.from(this.keyedHash(`${phone}:${otpInput}`), "hex");
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        await client.query(
          `INSERT INTO customer_otp_rate_limits(rate_key,window_started_at,request_count,updated_at)
           VALUES($1,now(),1,now())
           ON CONFLICT(rate_key) DO UPDATE SET
             request_count=CASE WHEN customer_otp_rate_limits.window_started_at < now()-interval '1 hour' THEN 1 ELSE customer_otp_rate_limits.request_count+1 END,
             window_started_at=CASE WHEN customer_otp_rate_limits.window_started_at < now()-interval '1 hour' THEN now() ELSE customer_otp_rate_limits.window_started_at END,
             updated_at=now()`,
          [verificationRateKey],
        );
        await client.query("UPDATE customer_otp_challenges SET attempts=attempts+1 WHERE id=$1", [row.id]);
        await client.query("COMMIT");
        transactionOpen = false;
        throw new UnauthorizedException("OTP is incorrect.");
      }
      await client.query("UPDATE customer_otp_challenges SET consumed_at=now() WHERE id=$1", [row.id]);
      await client.query("DELETE FROM customer_otp_rate_limits WHERE rate_key=$1", [verificationRateKey]);
      const existingUser = await client.query<{ id: string; status: string }>(
        "SELECT id,status FROM users WHERE phone_e164=$1 FOR UPDATE",
        [phone],
      );
      let existingRoles: string[] = [];
      if (existingUser.rows[0]) {
        const roleResult = await client.query<{ code: string }>(
          "SELECT r.code FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1",
          [existingUser.rows[0].id],
        );
        existingRoles = roleResult.rows.map((role) => role.code);
      }
      if (existingUser.rows[0] && !canSignInAsCustomer(existingUser.rows[0].status, existingRoles)) {
        throw new UnauthorizedException("This mobile number is not enabled for customer sign-in.");
      }
      if (existingUser.rows[0]) {
        userId = existingUser.rows[0].id;
        await client.query("UPDATE users SET phone_verified_at=COALESCE(phone_verified_at,now()),last_login_at=now() WHERE id=$1", [userId]);
      } else {
        const created = await client.query<{ id: string }>(
          "INSERT INTO users(phone_e164,display_name,status,phone_verified_at,last_login_at) VALUES($1,'Customer','active',now(),now()) RETURNING id",
          [phone],
        );
        userId = created.rows[0].id;
      }
      const customerRole = await client.query<{ id: string }>("SELECT id FROM roles WHERE code='customer'");
      if (!customerRole.rows[0]) throw new ServiceUnavailableException("Customer role is not configured.");
      await client.query("INSERT INTO user_roles(user_id,role_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [userId, customerRole.rows[0].id]);
      await client.query("INSERT INTO customer_profiles(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING", [userId]);
      await client.query(
        "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'customer.mobile_verified','user',$2,'{}'::jsonb)",
        [userId, userId],
      );
      await client.query("COMMIT");
      transactionOpen = false;
    } catch (error) {
      if (transactionOpen) await client.query("ROLLBACK");
      throw error;
    } finally {
      if (lockAcquired) await client.query("SELECT pg_advisory_unlock(hashtext($1))", [`customer-otp:${phone}`]).catch(() => undefined);
      client.release();
    }
    if (!userId) throw new UnauthorizedException("Customer sign-in could not be completed.");
    const session = await this.auth.issueCustomerSession(userId);
    return { success: true, ...session };
  }
}
