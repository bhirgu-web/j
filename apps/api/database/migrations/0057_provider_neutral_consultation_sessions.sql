-- Provider-neutral consultation session identity foundation.
-- Existing Pandit sessions are backfilled from their booking; no Jyotishi session
-- is activated by this migration. Transport and billing remain separately gated.
--
-- Fail closed if historical session ownership cannot be reconciled exactly.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM consultation_coin_sessions s
      LEFT JOIN bookings b ON b.id = s.booking_id
     WHERE b.id IS NULL
        OR b.provider_type IS NULL
        OR (b.provider_type = 'pandit'
            AND (b.pandit_profile_id IS NULL
                 OR s.pandit_profile_id IS DISTINCT FROM b.pandit_profile_id))
        OR (b.provider_type = 'jyotishi'
            AND (b.jyotishi_profile_id IS NULL
                 OR s.pandit_profile_id IS NOT NULL))
        OR b.provider_type NOT IN ('pandit','jyotishi')
  ) THEN
    RAISE EXCEPTION
      'Cannot add provider-neutral sessions: an existing session has missing or inconsistent booking ownership';
  END IF;
END $$;

ALTER TABLE consultation_coin_sessions
  ADD COLUMN provider_type text,
  ADD COLUMN jyotishi_profile_id uuid
    REFERENCES jyotishi_profiles(id) ON DELETE RESTRICT;

UPDATE consultation_coin_sessions s
   SET provider_type = b.provider_type,
       jyotishi_profile_id = b.jyotishi_profile_id
  FROM bookings b
 WHERE b.id = s.booking_id;

-- Pandit identity remains available for legacy 100ms/chat/billing paths.
-- Jyotishi identity is now representable, but application code must still
-- explicitly authorize the provider before enabling any session transport.
ALTER TABLE consultation_coin_sessions
  ALTER COLUMN pandit_profile_id DROP NOT NULL,
  ALTER COLUMN provider_type SET NOT NULL;

ALTER TABLE consultation_coin_sessions
  ADD CONSTRAINT consultation_session_provider_identity_check
  CHECK (
    (provider_type = 'pandit'
      AND pandit_profile_id IS NOT NULL
      AND jyotishi_profile_id IS NULL)
    OR
    (provider_type = 'jyotishi'
      AND pandit_profile_id IS NULL
      AND jyotishi_profile_id IS NOT NULL)
  ) NOT VALID;

ALTER TABLE consultation_coin_sessions
  VALIDATE CONSTRAINT consultation_session_provider_identity_check;

CREATE INDEX consultation_sessions_jyotishi_active_idx
  ON consultation_coin_sessions(jyotishi_profile_id, status, started_at DESC)
  WHERE provider_type = 'jyotishi';

COMMENT ON COLUMN consultation_coin_sessions.provider_type IS
  'Explicit session professional type, copied from the owning booking; transport remains separately permissioned.';
COMMENT ON COLUMN consultation_coin_sessions.jyotishi_profile_id IS
  'Jyotishi session owner when provider_type=jyotishi. Presence in this schema does not enable Jyotishi session transport or billing.';
