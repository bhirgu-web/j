import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import {
  createRecoveryCode,
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSecret,
  hashRecoveryCode,
  matchTotpCounter,
} from "./admin-mfa.crypto";
import { PublicUser } from "./auth.service";

const MFA_FRESHNESS_MINUTES = 10;
const ENROLLMENT_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MINUTES = 15;

type CredentialRow = {
  id: string;
  secret_ciphertext: Buffer;
  secret_iv: Buffer;
  secret_auth_tag: Buffer;
  encryption_key_version: string;
  confirmed_at: Date | null;
  enrollment_expires_at: Date | null;
};

@Injectable()
export class AdminMfaService {
  constructor(private readonly database: DatabaseService) {}

  private assertAdmin(user: PublicUser) {
    if (!user.roles.some((role) => role === "admin" || role === "super_admin")) {
      throw new ForbiddenException("Administrator role required.");
    }
  }

  private encryptionConfig() {
    const version = process.env.ADMIN_MFA_KEY_VERSION?.trim();
    const rawKeyring = process.env.ADMIN_MFA_ENCRYPTION_KEYS;
    const keys: Record<string, Buffer> = {};
    if (rawKeyring) {
      try {
        const parsed = JSON.parse(rawKeyring) as Record<string, unknown>;
        for (const [keyVersion, keyHex] of Object.entries(parsed)) {
          if (!keyVersion || typeof keyHex !== "string" || !/^[a-f0-9]{64}$/i.test(keyHex)) {
            throw new Error("Invalid MFA keyring entry.");
          }
          keys[keyVersion] = Buffer.from(keyHex, "hex");
        }
      } catch {
        throw new HttpException("Administrator MFA keyring is invalid.", HttpStatus.SERVICE_UNAVAILABLE);
      }
    } else {
      const legacyKey = process.env.ADMIN_MFA_ENCRYPTION_KEY;
      if (legacyKey && /^[a-f0-9]{64}$/i.test(legacyKey) && version) {
        keys[version] = Buffer.from(legacyKey, "hex");
      }
    }
    if (!version || !keys[version]) {
      throw new HttpException("Administrator MFA active encryption key is not configured.", HttpStatus.SERVICE_UNAVAILABLE);
    }
    return { key: keys[version], version, keys };
  }

  private associatedData(userId: string) {
    return `karma-phal-jyotish:admin-mfa:v1:${userId}`;
  }

  private async beginAttempt(userId: string) {
    const result = await this.database.query<{ locked: boolean }>(
      `INSERT INTO admin_mfa_attempt_limits (user_id, window_started_at, attempts, locked_until)
       VALUES ($1, now(), 1, NULL)
       ON CONFLICT (user_id) DO UPDATE SET
         attempts = CASE
           WHEN admin_mfa_attempt_limits.window_started_at < now() - ($2 * interval '1 minute') THEN 1
           ELSE admin_mfa_attempt_limits.attempts + 1
         END,
         window_started_at = CASE
           WHEN admin_mfa_attempt_limits.window_started_at < now() - ($2 * interval '1 minute') THEN now()
           ELSE admin_mfa_attempt_limits.window_started_at
         END,
         locked_until = CASE
           WHEN admin_mfa_attempt_limits.window_started_at < now() - ($2 * interval '1 minute') THEN NULL
           WHEN admin_mfa_attempt_limits.locked_until > now() THEN admin_mfa_attempt_limits.locked_until
           WHEN admin_mfa_attempt_limits.attempts + 1 > $3 THEN now() + ($2 * interval '1 minute')
           ELSE admin_mfa_attempt_limits.locked_until
         END
       RETURNING COALESCE(locked_until > now(), false) AS locked`,
      [userId, ATTEMPT_WINDOW_MINUTES, MAX_ATTEMPTS],
    );
    if (result.rows[0]?.locked) {
      throw new HttpException("Too many MFA attempts. Try again later.", HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private sessionTokenHash(token: string) {
    if (!token || token.length > 128) throw new UnauthorizedException("Session required.");
    return createHash("sha256").update(token).digest("hex");
  }

  private async clearFailures(userId: string) {
    await this.database.query("DELETE FROM admin_mfa_attempt_limits WHERE user_id = $1", [userId]);
  }

  async status(user: PublicUser) {
    this.assertAdmin(user);
    const result = await this.database.query<{ enabled: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM admin_mfa_credentials
         WHERE user_id = $1 AND confirmed_at IS NOT NULL AND disabled_at IS NULL
       ) AS enabled`,
      [user.id],
    );
    const verifiedAt = user.adminMfaVerifiedAt ? new Date(user.adminMfaVerifiedAt).getTime() : Number.NaN;
    return {
      enabled: Boolean(result.rows[0]?.enabled),
      sessionVerified: Number.isFinite(verifiedAt) && verifiedAt > Date.now() - MFA_FRESHNESS_MINUTES * 60_000 && verifiedAt <= Date.now() + 30_000,
      freshForSeconds: MFA_FRESHNESS_MINUTES * 60,
    };
  }

  async beginEnrollment(user: PublicUser) {
    this.assertAdmin(user);
    const { key, version } = this.encryptionConfig();
    const existing = await this.database.query<{ confirmed_at: Date | null }>(
      "SELECT confirmed_at FROM admin_mfa_credentials WHERE user_id = $1 AND disabled_at IS NULL",
      [user.id],
    );
    if (existing.rows[0]?.confirmed_at) {
      throw new ConflictException("Administrator MFA is already enabled.");
    }

    const secret = generateTotpSecret();
    const encrypted = encryptTotpSecret(secret, key, this.associatedData(user.id));
    const result = await this.database.query(
      `INSERT INTO admin_mfa_credentials
         (user_id, secret_ciphertext, secret_iv, secret_auth_tag, encryption_key_version, enrollment_expires_at, confirmed_at, disabled_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, now() + interval '${ENROLLMENT_TTL_MINUTES} minutes', NULL, NULL, now())
       ON CONFLICT (user_id) DO UPDATE SET
         secret_ciphertext = EXCLUDED.secret_ciphertext,
         secret_iv = EXCLUDED.secret_iv,
         secret_auth_tag = EXCLUDED.secret_auth_tag,
         encryption_key_version = EXCLUDED.encryption_key_version,
         enrollment_expires_at = EXCLUDED.enrollment_expires_at,
         last_totp_counter = NULL,
         confirmed_at = NULL,
         disabled_at = NULL,
         updated_at = now()
       WHERE admin_mfa_credentials.confirmed_at IS NULL OR admin_mfa_credentials.disabled_at IS NOT NULL
       RETURNING id`,
      [user.id, encrypted.ciphertext, encrypted.iv, encrypted.authTag, version],
    );
    if (!result.rows[0]) throw new ConflictException("MFA enrollment cannot be restarted.");
    await this.database.query(
      "UPDATE admin_mfa_recovery_codes SET used_at = COALESCE(used_at, now()) WHERE credential_id = $1 AND used_at IS NULL",
      [result.rows[0].id],
    );
    const issuer = encodeURIComponent("Karma Phal Jyotish");
    const account = encodeURIComponent(user.email);
    const uri = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
    await this.database.query(
      `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type)
       VALUES ($1, $1, 'admin.mfa.enrollment_started', 'user', $2, 'admin.mfa.enrollment_started')`,
      [user.id, user.id],
    );
    return { secret, otpauthUri: uri, expiresInSeconds: ENROLLMENT_TTL_MINUTES * 60 };
  }

  async confirmEnrollment(user: PublicUser, code: string, sessionToken: string) {
    this.assertAdmin(user);
    const credential = await this.getCredential(user.id);
    if (!credential || credential.confirmed_at || !credential.enrollment_expires_at ||
        credential.enrollment_expires_at.getTime() <= Date.now()) {
      throw new BadRequestException("MFA enrollment is missing or expired. Start again.");
    }
    await this.beginAttempt(user.id);
    const secret = this.decrypt(credential, user.id);
    const matchedCounter = matchTotpCounter(secret, code, Date.now(), 1);
    if (matchedCounter === null) {
      throw new UnauthorizedException("Invalid verification code.");
    }

    const recoveryCodes = Array.from({ length: 10 }, () => createRecoveryCode());
    const tokenHash = this.sessionTokenHash(sessionToken);
    const confirmed = await this.database.query<{ id: string }>(
      `WITH active_session AS (
         SELECT id FROM sessions
         WHERE token_hash = $4 AND user_id = $1 AND revoked_at IS NULL AND expires_at > now()
         FOR UPDATE
       ), confirmed AS (
         UPDATE admin_mfa_credentials
         SET confirmed_at = now(), enrollment_expires_at = NULL, last_totp_counter = $3, updated_at = now()
         WHERE user_id = $1 AND confirmed_at IS NULL AND enrollment_expires_at > now()
           AND (last_totp_counter IS NULL OR last_totp_counter < $3)
           AND EXISTS (SELECT 1 FROM active_session)
         RETURNING id
       ), inserted AS (
         INSERT INTO admin_mfa_recovery_codes (credential_id, code_hash)
         SELECT confirmed.id, code.code_hash
         FROM confirmed
         CROSS JOIN jsonb_to_recordset($2::jsonb) AS code(code_hash text)
         RETURNING credential_id
       ), verified AS (
         UPDATE sessions SET mfa_verified_at = now(), mfa_method = 'totp'
         WHERE id IN (SELECT id FROM active_session)
           AND EXISTS (SELECT 1 FROM inserted)
         RETURNING id
       )
       SELECT confirmed.id FROM confirmed
       WHERE EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM verified)`,
      [user.id, JSON.stringify(recoveryCodes.map((entry) => ({ code_hash: entry.codeHash }))), matchedCounter, tokenHash],
    );
    if (!confirmed.rows[0]) throw new ConflictException("MFA enrollment confirmation could not be completed.");
    await this.clearFailures(user.id);
    await this.database.query(
      `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type)
       VALUES ($1, $1, 'admin.mfa.enabled', 'user', $2, 'admin.mfa.enabled')`,
      [user.id, user.id],
    );
    return { enabled: true, recoveryCodes: recoveryCodes.map((entry) => entry.code) };
  }

  async verifyLogin(user: PublicUser, code: string, sessionToken: string) {
    this.assertAdmin(user);
    const credential = await this.getCredential(user.id);
    if (!credential?.confirmed_at) {
      throw new ForbiddenException("Administrator MFA enrollment is required.");
    }
    await this.beginAttempt(user.id);
    const secret = this.decrypt(credential, user.id);
    const matchedCounter = matchTotpCounter(secret, code, Date.now(), 1);
    if (matchedCounter === null) {
      throw new UnauthorizedException("Invalid verification code.");
    }
    const tokenHash = this.sessionTokenHash(sessionToken);
    const consumed = await this.database.query(
      `WITH active_session AS (
         SELECT id FROM sessions
         WHERE token_hash = $1 AND user_id = $2 AND revoked_at IS NULL AND expires_at > now()
         FOR UPDATE
       ), consumed AS (
         UPDATE admin_mfa_credentials SET last_totp_counter = $4, updated_at = now()
         WHERE id = $3 AND (last_totp_counter IS NULL OR last_totp_counter < $4)
           AND EXISTS (SELECT 1 FROM active_session)
         RETURNING id
       ), verified AS (
         UPDATE sessions SET mfa_verified_at = now(), mfa_method = 'totp'
         WHERE id IN (SELECT id FROM active_session)
           AND EXISTS (SELECT 1 FROM consumed)
         RETURNING id
       )
       SELECT id FROM verified`,
      [tokenHash, user.id, credential.id, matchedCounter],
    );
    if (!consumed.rows[0]) throw new UnauthorizedException("This verification code or session is no longer valid.");
    await this.clearFailures(user.id);
    await this.database.query(
      `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type)
       VALUES ($1, $1, 'admin.mfa.verified', 'user', $2, 'admin.mfa.verified')`,
      [user.id, user.id],
    );
    return { verified: true, freshForSeconds: MFA_FRESHNESS_MINUTES * 60 };
  }

  async redeemRecoveryCode(user: PublicUser, code: string, sessionToken: string) {
    this.assertAdmin(user);
    const credential = await this.database.query<{ id: string }>(
      "SELECT id FROM admin_mfa_credentials WHERE user_id = $1 AND confirmed_at IS NOT NULL AND disabled_at IS NULL",
      [user.id],
    );
    if (!credential.rows[0]) throw new ForbiddenException("Administrator MFA is not enabled.");
    await this.beginAttempt(user.id);
    const tokenHash = this.sessionTokenHash(sessionToken);
    const consumed = await this.database.query(
      `WITH active_session AS (
         SELECT id FROM sessions
         WHERE token_hash = $1 AND user_id = $2 AND revoked_at IS NULL AND expires_at > now()
         FOR UPDATE
       ), consumed AS (
         UPDATE admin_mfa_recovery_codes
         SET used_at = now()
         WHERE credential_id = $3 AND code_hash = $4 AND used_at IS NULL
           AND EXISTS (SELECT 1 FROM active_session)
         RETURNING id
       ), verified AS (
         UPDATE sessions SET mfa_verified_at = now(), mfa_method = 'recovery_code'
         WHERE id IN (SELECT id FROM active_session)
           AND EXISTS (SELECT 1 FROM consumed)
         RETURNING id
       )
       SELECT id FROM verified`,
      [tokenHash, user.id, credential.rows[0].id, hashRecoveryCode(code)],
    );
    if (!consumed.rows[0]) {
      throw new UnauthorizedException("Invalid recovery code or session.");
    }
    await this.clearFailures(user.id);
    await this.database.query(
      `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type)
       VALUES ($1, $1, 'admin.mfa.recovery_used', 'user', $2, 'admin.mfa.recovery_used')`,
      [user.id, user.id],
    );
    return { verified: true, recoveryCodeConsumed: true, freshForSeconds: MFA_FRESHNESS_MINUTES * 60 };
  }

  private async getCredential(userId: string): Promise<CredentialRow | null> {
    const result = await this.database.query<CredentialRow>(
      `SELECT id, secret_ciphertext, secret_iv, secret_auth_tag, encryption_key_version,
              confirmed_at, enrollment_expires_at
       FROM admin_mfa_credentials
       WHERE user_id = $1 AND disabled_at IS NULL`,
      [userId],
    );
    return result.rows[0] ?? null;
  }

  private decrypt(credential: CredentialRow, userId: string) {
    const { keys } = this.encryptionConfig();
    const key = keys[credential.encryption_key_version];
    if (!key) {
      throw new HttpException(
        "The encryption key for an existing MFA credential is unavailable.",
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return decryptTotpSecret({
      ciphertext: credential.secret_ciphertext,
      iv: credential.secret_iv,
      authTag: credential.secret_auth_tag,
    }, key, this.associatedData(userId));
  }

  private assertFreshSuperAdmin(user: PublicUser) {
    if (!Array.isArray(user.roles) || user.roles.length !== 1 || user.roles[0] !== "super_admin") {
      throw new ForbiddenException("The exact Super Admin role is required for key rotation.");
    }
    const verifiedAt = user.adminMfaVerifiedAt ? new Date(user.adminMfaVerifiedAt).getTime() : Number.NaN;
    if (!Number.isFinite(verifiedAt) ||
        verifiedAt <= Date.now() - MFA_FRESHNESS_MINUTES * 60_000 ||
        verifiedAt > Date.now() + 30_000) {
      throw new ForbiddenException("Recent MFA verification is required for key rotation.");
    }
  }

  async rotateEncryptionKeys(user: PublicUser) {
    this.assertFreshSuperAdmin(user);
    const { key: activeKey, version: activeVersion, keys } = this.encryptionConfig();

    return this.database.withTransaction(async (client) => {
      // Prevent concurrent enrollment/insertion while taking the credential snapshot.
      await client.query("LOCK TABLE admin_mfa_credentials IN SHARE ROW EXCLUSIVE MODE");
      // Lock every existing credential so concurrent row changes wait for this transaction.
      const result = await client.query<CredentialRow & { user_id: string }>(
        `SELECT id, user_id, secret_ciphertext, secret_iv, secret_auth_tag,
                encryption_key_version, confirmed_at, enrollment_expires_at
         FROM admin_mfa_credentials
         ORDER BY user_id
         FOR UPDATE`,
      );
      const pending: Array<{
        credential: CredentialRow & { user_id: string };
        encrypted: ReturnType<typeof encryptTotpSecret>;
      }> = [];
      let unchanged = 0;

      // Authenticate/decrypt all credentials before the first write.
      for (const credential of result.rows) {
        if (credential.encryption_key_version === activeVersion) {
          unchanged += 1;
          continue;
        }
        const oldKey = keys[credential.encryption_key_version];
        if (!oldKey) {
          throw new HttpException(
            "Rotation stopped: an existing MFA encryption key is missing from the keyring.",
            HttpStatus.SERVICE_UNAVAILABLE,
          );
        }
        const plaintext = decryptTotpSecret({
          ciphertext: credential.secret_ciphertext,
          iv: credential.secret_iv,
          authTag: credential.secret_auth_tag,
        }, oldKey, this.associatedData(credential.user_id));
        pending.push({
          credential,
          encrypted: encryptTotpSecret(plaintext, activeKey, this.associatedData(credential.user_id)),
        });
      }

      for (const item of pending) {
        const updated = await client.query(
          `UPDATE admin_mfa_credentials
           SET secret_ciphertext = $2, secret_iv = $3, secret_auth_tag = $4,
               encryption_key_version = $5, updated_at = now()
           WHERE id = $1 AND encryption_key_version = $6`,
          [item.credential.id, item.encrypted.ciphertext, item.encrypted.iv, item.encrypted.authTag,
            activeVersion, item.credential.encryption_key_version],
        );
        if (updated.rowCount !== 1) {
          throw new ConflictException("An MFA credential changed during key rotation. Keep all keys and retry.");
        }
      }

      // The audit event commits with the ciphertext changes or neither is committed.
      await client.query(
        `INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type, metadata)
         VALUES ($1, $1, 'admin.mfa.encryption_keys_rotated', 'admin_mfa_credentials', $2,
                 'admin.mfa.encryption_keys_rotated', jsonb_build_object(
                   'active_key_version', $3::text, 'rotated_credentials', $4::integer, 'unchanged_credentials', $5::integer
                 ))`,
        [user.id, user.id, activeVersion, pending.length, unchanged],
      );
      return {
        rotatedCredentials: pending.length,
        unchangedCredentials: unchanged,
        activeKeyVersion: activeVersion,
      };
    });
  }

}
