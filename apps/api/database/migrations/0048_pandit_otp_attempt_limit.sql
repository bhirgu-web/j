-- Keep the Pandit OTP attempt counter bounded at the same five-attempt limit
-- enforced by the verification service.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'pandit_otp_challenges_attempts_check'
      AND conrelid = 'pandit_otp_challenges'::regclass
  ) THEN
    ALTER TABLE pandit_otp_challenges
      ADD CONSTRAINT pandit_otp_challenges_attempts_check
      CHECK (attempts BETWEEN 0 AND 5);
  END IF;
END $$;
