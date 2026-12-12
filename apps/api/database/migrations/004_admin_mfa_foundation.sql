-- Admin MFA persistence foundation.
-- This migration stores only authenticated-encryption output and one-way recovery-code hashes.
-- It does not enable admin access or create privileged accounts by itself.

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS mfa_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS mfa_method text
    CHECK (mfa_method IS NULL OR mfa_method IN ('totp', 'recovery_code'));

CREATE TABLE IF NOT EXISTS admin_mfa_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  secret_ciphertext bytea NOT NULL,
  secret_iv bytea NOT NULL CHECK (octet_length(secret_iv) = 12),
  secret_auth_tag bytea NOT NULL CHECK (octet_length(secret_auth_tag) = 16),
  encryption_key_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  disabled_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_mfa_confirmation_order
    CHECK (disabled_at IS NULL OR confirmed_at IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS admin_mfa_recovery_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credential_id uuid NOT NULL REFERENCES admin_mfa_credentials(id) ON DELETE CASCADE,
  code_hash char(64) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz
);

CREATE INDEX IF NOT EXISTS admin_mfa_recovery_unused_idx
  ON admin_mfa_recovery_codes (credential_id, created_at)
  WHERE used_at IS NULL;

CREATE INDEX IF NOT EXISTS sessions_admin_mfa_idx
  ON sessions (user_id, mfa_verified_at)
  WHERE revoked_at IS NULL;
