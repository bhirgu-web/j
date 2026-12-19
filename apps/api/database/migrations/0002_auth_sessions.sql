-- Authentication persistence primitives for Karma Phal.
-- Secrets and OTP values must NEVER be stored in plaintext. Store SHA-256/HMAC
-- digests only; application code must use a server-side pepper for OTP digests.
-- This migration creates schema only; it does not enable login or issue sessions.

INSERT INTO roles (code, label) VALUES
  ('jyotishi', 'Jyotishi')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_digest bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  CONSTRAINT auth_sessions_digest_length CHECK (octet_length(token_digest) = 32),
  CONSTRAINT auth_sessions_expiry_after_creation CHECK (expires_at > created_at),
  CONSTRAINT auth_sessions_revocation_after_creation CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);

CREATE INDEX IF NOT EXISTS auth_sessions_user_active_idx
  ON auth_sessions(user_id, expires_at DESC)
  WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS auth_sessions_expiry_idx
  ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS auth_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destination text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('sms', 'email')),
  purpose text NOT NULL CHECK (purpose IN ('login', 'registration', 'phone_verification', 'email_verification')),
  code_digest bytea NOT NULL,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
  max_attempts smallint NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  CONSTRAINT auth_otp_digest_length CHECK (octet_length(code_digest) = 32),
  CONSTRAINT auth_otp_expiry_after_creation CHECK (expires_at > created_at),
  CONSTRAINT auth_otp_consumption_after_creation CHECK (consumed_at IS NULL OR consumed_at >= created_at)
);

CREATE INDEX IF NOT EXISTS auth_otp_destination_recent_idx
  ON auth_otp_challenges(destination, created_at DESC);
CREATE INDEX IF NOT EXISTS auth_otp_expiry_idx
  ON auth_otp_challenges(expires_at);

CREATE TABLE IF NOT EXISTS auth_login_throttles (
  destination_digest bytea PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  failure_count integer NOT NULL DEFAULT 0 CHECK (failure_count BETWEEN 0 AND 1000),
  blocked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_throttle_digest_length CHECK (octet_length(destination_digest) = 32),
  CONSTRAINT auth_throttle_block_after_window CHECK (blocked_until IS NULL OR blocked_until >= window_started_at)
);
