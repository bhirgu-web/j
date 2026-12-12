-- One-time, short-lived email verification tokens.
-- Raw tokens are never persisted; only SHA-256 hashes are stored.
CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  consumed_at timestamptz,
  CONSTRAINT email_verification_token_expiry_after_creation
    CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS email_verification_tokens_user_recent_idx
  ON email_verification_tokens (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS email_verification_tokens_expiry_idx
  ON email_verification_tokens (expires_at)
  WHERE consumed_at IS NULL;

-- At most one unconsumed token can exist per account, including during
-- concurrent resend attempts. Expired tokens are consumed before replacement.
CREATE UNIQUE INDEX IF NOT EXISTS email_verification_tokens_one_active_per_user_idx
  ON email_verification_tokens (user_id)
  WHERE consumed_at IS NULL;
