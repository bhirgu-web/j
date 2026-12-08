ALTER TABLE admin_mfa_credentials
  ADD COLUMN IF NOT EXISTS enrollment_expires_at timestamptz;

CREATE TABLE IF NOT EXISTS admin_mfa_attempt_limits (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  locked_until timestamptz
);
\nALTER TABLE admin_mfa_credentials\n  ADD COLUMN IF NOT EXISTS last_totp_counter bigint;\n