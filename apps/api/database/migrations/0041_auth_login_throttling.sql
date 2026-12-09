-- Persistent, cross-instance login throttling and privacy-preserving authentication audit.
CREATE TABLE IF NOT EXISTS auth_login_attempts (
  identifier_hash char(64) PRIMARY KEY,
  failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  window_started_at timestamptz NOT NULL,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_login_attempts_lock_idx
  ON auth_login_attempts (locked_until) WHERE locked_until IS NOT NULL;

CREATE TABLE IF NOT EXISTS auth_login_events (
  id bigserial PRIMARY KEY,
  identifier_hash char(64) NOT NULL,
  audience text NOT NULL CHECK (audience IN ('admin','super_admin','pandit','jyotishi','customer')),
  outcome text NOT NULL CHECK (outcome IN ('success','failure')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_login_events_created_idx ON auth_login_events (created_at DESC);
CREATE INDEX IF NOT EXISTS auth_login_events_identifier_idx ON auth_login_events (identifier_hash, created_at DESC);
