import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes } from "node:crypto";
import test from "node:test";
import { Pool } from "pg";
import { DatabaseService } from "../database/database.service";
import { AdminMfaService } from "./admin-mfa.service";
import { decodeBase32 } from "./admin-mfa.crypto";
import type { PublicUser } from "./auth.service";

function totpCode(secret: string, nowMs = Date.now()): string {
  const counter = BigInt(Math.floor(nowMs / 30_000));
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(counter);
  const digest = createHmac("sha1", decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

test("Admin MFA persists enrollment, consumes TOTP counters and recovery codes in PostgreSQL", {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const connectionString = process.env.TEST_DATABASE_URL!;
  const adminPool = new Pool({ connectionString });
  const schema = `kpf_mfa_it_${randomBytes(6).toString("hex")}`;
  await adminPool.query(`CREATE SCHEMA "${schema}"`);
  const pool = new Pool({
    connectionString,
    options: `-c search_path=${schema}`,
    max: 2,
  });
  const previousKey = process.env.ADMIN_MFA_ENCRYPTION_KEY;
  const previousVersion = process.env.ADMIN_MFA_KEY_VERSION;
  process.env.ADMIN_MFA_ENCRYPTION_KEY = randomBytes(32).toString("hex");
  process.env.ADMIN_MFA_KEY_VERSION = "integration-test-v1";

  try {
    await pool.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        email text NOT NULL,
        status text NOT NULL
      );
      CREATE TABLE sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id),
        token_hash char(64) NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz,
        mfa_verified_at timestamptz,
        mfa_method text
      );
      CREATE TABLE admin_mfa_credentials (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        secret_ciphertext bytea NOT NULL,
        secret_iv bytea NOT NULL,
        secret_auth_tag bytea NOT NULL,
        encryption_key_version text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        confirmed_at timestamptz,
        disabled_at timestamptz,
        updated_at timestamptz NOT NULL DEFAULT now(),
        enrollment_expires_at timestamptz,
        last_totp_counter bigint
      );
      CREATE TABLE admin_mfa_recovery_codes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        credential_id uuid NOT NULL REFERENCES admin_mfa_credentials(id) ON DELETE CASCADE,
        code_hash char(64) NOT NULL UNIQUE,
        created_at timestamptz NOT NULL DEFAULT now(),
        used_at timestamptz
      );
      CREATE TABLE admin_mfa_attempt_limits (
        user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        window_started_at timestamptz NOT NULL DEFAULT now(),
        attempts integer NOT NULL DEFAULT 0,
        locked_until timestamptz
      );
      CREATE TABLE audit_logs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        actor_user_id uuid,
        target_user_id uuid,
        action text NOT NULL,
        entity_type text NOT NULL,
        entity_id text,
        event_type text NOT NULL
      );
    `);

    const userId = "11111111-1111-4111-8111-111111111111";
    const user: PublicUser = {
      id: userId,
      email: "admin@example.test",
      status: "active",
      emailVerified: true,
      roles: ["admin"],
    };
    await pool.query("INSERT INTO users (id, email, status) VALUES ($1, $2, 'active')", [userId, user.email]);

    const makeSession = async () => {
      const token = randomBytes(32).toString("base64url");
      const tokenHash = createHash("sha256").update(token).digest("hex");
      await pool.query(
        "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
        [userId, tokenHash],
      );
      return token;
    };

    const database = {
      query: (sql: string, values?: unknown[]) => pool.query(sql, values as never[] | undefined),
    } as unknown as DatabaseService;
    const service = new AdminMfaService(database);

    const firstSession = await makeSession();
    const enrollment = await service.beginEnrollment(user);
    const confirmation = await service.confirmEnrollment(
      user,
      totpCode(enrollment.secret),
      firstSession,
    );
    assert.equal(confirmation.enabled, true);
    assert.equal(confirmation.recoveryCodes.length, 10);

    const credential = await pool.query(
      "SELECT confirmed_at, last_totp_counter FROM admin_mfa_credentials WHERE user_id = $1",
      [userId],
    );
    assert.ok(credential.rows[0].confirmed_at);
    assert.ok(Number(credential.rows[0].last_totp_counter) >= 0);

    const replaySession = await makeSession();
    await assert.rejects(
      () => service.verifyLogin(user, totpCode(enrollment.secret), replaySession),
      (error: unknown) => (error as { getStatus?: () => number }).getStatus?.() === 401,
    );

    const recoverySession = await makeSession();
    const recoveryCode = confirmation.recoveryCodes[0];
    const redeemed = await service.redeemRecoveryCode(user, recoveryCode, recoverySession);
    assert.equal(redeemed.recoveryCodeConsumed, true);
    await assert.rejects(
      () => service.redeemRecoveryCode(user, recoveryCode, recoverySession),
      (error: unknown) => (error as { getStatus?: () => number }).getStatus?.() === 401,
    );

    const used = await pool.query(
      "SELECT count(*)::int AS count FROM admin_mfa_recovery_codes WHERE used_at IS NOT NULL",
    );
    assert.equal(used.rows[0].count, 1);
    const verified = await pool.query(
      "SELECT count(*)::int AS count FROM sessions WHERE mfa_verified_at IS NOT NULL",
    );
    assert.equal(verified.rows[0].count, 2);

    await pool.query("DELETE FROM admin_mfa_attempt_limits WHERE user_id = $1", [userId]);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await assert.rejects(
        () => service.verifyLogin(user, "not-six", "unused-session-token"),
        (error: unknown) => (error as { getStatus?: () => number }).getStatus?.() === 401,
      );
    }
    await assert.rejects(
      () => service.verifyLogin(user, "not-six", "unused-session-token"),
      (error: unknown) => (error as { getStatus?: () => number }).getStatus?.() === 429,
    );

    await pool.query("DELETE FROM admin_mfa_attempt_limits WHERE user_id = $1", [userId]);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await assert.rejects(
        () => service.verifyLogin(user, "not-six", "unused-session-token"),
        (error: unknown) => (error as { getStatus?: () => number }).getStatus?.() === 401,
      );
    }
    await assert.rejects(
      () => service.verifyLogin(user, "not-six", "unused-session-token"),
      (error: unknown) => (error as { getStatus?: () => number }).getStatus?.() === 429,
    );
  } finally {
    if (previousKey === undefined) delete process.env.ADMIN_MFA_ENCRYPTION_KEY;
    else process.env.ADMIN_MFA_ENCRYPTION_KEY = previousKey;
    if (previousVersion === undefined) delete process.env.ADMIN_MFA_KEY_VERSION;
    else process.env.ADMIN_MFA_KEY_VERSION = previousVersion;
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await adminPool.end();
  }
});
