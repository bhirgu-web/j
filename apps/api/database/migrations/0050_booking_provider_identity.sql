-- Provider identity foundation for Pandit + Jyotishi consultations.
-- Additive only: existing Pandit profile references and all non-professional bookings remain intact.
-- No Jyotishi booking, payment, session or settlement is enabled by this migration.

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS provider_type text,
  ADD COLUMN IF NOT EXISTS jyotishi_profile_id uuid
    REFERENCES jyotishi_profiles(id) ON DELETE RESTRICT;

-- Existing provider-owned bookings are Pandit bookings. General/non-professional
-- bookings (pandit_profile_id IS NULL) deliberately retain a NULL provider_type.
UPDATE bookings
   SET provider_type = 'pandit'
 WHERE pandit_profile_id IS NOT NULL
   AND provider_type IS NULL;

-- Fail migration rather than guessing ownership for inconsistent pre-existing rows.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM bookings
     WHERE (pandit_profile_id IS NOT NULL AND jyotishi_profile_id IS NOT NULL)
        OR (pandit_profile_id IS NOT NULL AND provider_type IS DISTINCT FROM 'pandit')
        OR (jyotishi_profile_id IS NOT NULL AND provider_type IS DISTINCT FROM 'jyotishi')
        OR (provider_type = 'pandit' AND pandit_profile_id IS NULL)
        OR (provider_type = 'jyotishi' AND jyotishi_profile_id IS NULL)
        OR (provider_type IS NOT NULL AND provider_type NOT IN ('pandit','jyotishi'))
  ) THEN
    RAISE EXCEPTION 'Cannot add provider identity: existing booking provider references are inconsistent';
  END IF;
END $$;

ALTER TABLE bookings
  ADD CONSTRAINT bookings_provider_identity_check
  CHECK (
    (provider_type IS NULL AND pandit_profile_id IS NULL AND jyotishi_profile_id IS NULL)
    OR
    (provider_type = 'pandit' AND pandit_profile_id IS NOT NULL AND jyotishi_profile_id IS NULL)
    OR
    (provider_type = 'jyotishi' AND pandit_profile_id IS NULL AND jyotishi_profile_id IS NOT NULL)
  ) NOT VALID;

ALTER TABLE bookings
  VALIDATE CONSTRAINT bookings_provider_identity_check;

CREATE INDEX IF NOT EXISTS bookings_provider_pandit_schedule_idx
  ON bookings(pandit_profile_id, scheduled_at, status)
  WHERE provider_type = 'pandit';

CREATE INDEX IF NOT EXISTS bookings_provider_jyotishi_schedule_idx
  ON bookings(jyotishi_profile_id, scheduled_at, status)
  WHERE provider_type = 'jyotishi';

COMMENT ON COLUMN bookings.provider_type IS
  'Explicit professional owner for provider-led bookings; NULL for general bookings without a professional assignment.';
COMMENT ON COLUMN bookings.jyotishi_profile_id IS
  'Jyotishi owner for provider_type=jyotishi. Pandit ownership continues to use pandit_profile_id.';
