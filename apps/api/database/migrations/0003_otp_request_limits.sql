-- Per-destination OTP send throttling. Stores keyed digests, never raw phone/email values.
CREATE TABLE IF NOT EXISTS auth_otp_request_limits (
  destination_digest bytea PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count BETWEEN 0 AND 10000),
  blocked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_otp_request_digest_length CHECK (octet_length(destination_digest) = 32),
  CONSTRAINT auth_otp_request_block_after_window CHECK (blocked_until IS NULL OR blocked_until >= window_started_at)
);
