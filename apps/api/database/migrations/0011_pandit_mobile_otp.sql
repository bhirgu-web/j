-- Pandit-specific OTP challenges. Kept separate from customer challenges to prevent audience crossover.
CREATE TABLE IF NOT EXISTS pandit_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 text NOT NULL,
  otp_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  resend_after timestamptz NOT NULL,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  consumed_at timestamptz,
  request_ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pandit_otp_phone_created_idx ON pandit_otp_challenges(phone_e164,created_at DESC);
CREATE INDEX IF NOT EXISTS pandit_otp_expiry_idx ON pandit_otp_challenges(expires_at) WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS pandit_otp_created_at_idx ON pandit_otp_challenges(created_at);

CREATE TABLE IF NOT EXISTS pandit_otp_rate_limits (
  rate_key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count>=0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pandit_otp_rate_limits_updated_at_idx ON pandit_otp_rate_limits(updated_at);
COMMENT ON TABLE pandit_otp_challenges IS 'Pandit-only short-lived OTP challenges; keyed hashes only, never log raw OTP values.';
