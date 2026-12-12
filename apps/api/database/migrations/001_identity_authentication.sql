-- Authentication additions for the existing Karma Phal Jyotish core schema.
-- 0001_core.sql owns users, roles, user_roles, pandit_profiles and audit_logs.
-- Keep their existing UUID keys and required columns; do not recreate them with incompatible types.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS users_email_normalized_unique_idx
  ON users (lower(btrim(email)))
  WHERE email IS NOT NULL;

ALTER TABLE user_roles
  ADD COLUMN IF NOT EXISTS assigned_by uuid REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS event_type text,
  ADD COLUMN IF NOT EXISTS target_user_id uuid REFERENCES users(id) ON DELETE SET NULL;

INSERT INTO roles (code, label)
VALUES
  ('customer', 'Customer'),
  ('pandit', 'Pandit'),
  ('admin', 'Administrator'),
  ('support', 'Support'),
  ('finance', 'Finance'),
  ('reviewer', 'Verification Reviewer'),
  ('operations', 'Operations')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  ip_hash char(64),
  user_agent text
);

CREATE INDEX IF NOT EXISTS sessions_user_active_idx
  ON sessions (user_id, expires_at) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key_hash char(64) PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0)
);
