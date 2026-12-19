-- Bind OTP challenges to a server-resolved account when the flow targets an
-- existing account. NULL is reserved for pre-account registration/verification.
-- API code must derive user_id from trusted server-side lookup, never request input.

ALTER TABLE auth_otp_challenges
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS auth_otp_user_recent_idx
  ON auth_otp_challenges(user_id, created_at DESC)
  WHERE user_id IS NOT NULL;
