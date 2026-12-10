-- Configurable reservation capacity for scheduled per-minute consultations.
-- Existing rates and bookings remain nullable: no duration is inferred retroactively.
ALTER TABLE consultation_inr_rates
  ADD COLUMN IF NOT EXISTS max_slot_duration_minutes integer;

ALTER TABLE consultation_inr_rates
  ADD CONSTRAINT consultation_inr_rates_max_slot_duration_check
  CHECK (
    max_slot_duration_minutes IS NULL
    OR max_slot_duration_minutes BETWEEN 1 AND 1440
  ),
  ADD CONSTRAINT consultation_inr_rates_slot_duration_method_check
  CHECK (pricing_method = 'per_minute' OR max_slot_duration_minutes IS NULL);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS slot_duration_minutes integer,
  ADD COLUMN IF NOT EXISTS provider_timezone text;

ALTER TABLE bookings
  ADD CONSTRAINT bookings_slot_duration_minutes_check
  CHECK (
    slot_duration_minutes IS NULL
    OR slot_duration_minutes BETWEEN 1 AND 1440
  );

ALTER TABLE bookings
  ADD CONSTRAINT bookings_provider_timezone_nonblank_check
  CHECK (
    provider_timezone IS NULL
    OR length(btrim(provider_timezone)) BETWEEN 1 AND 80
  ),
  ADD CONSTRAINT bookings_slot_timezone_pair_check
  CHECK (
    (slot_duration_minutes IS NULL AND provider_timezone IS NULL)
    OR (slot_duration_minutes IS NOT NULL AND provider_timezone IS NOT NULL)
  );

COMMENT ON COLUMN consultation_inr_rates.max_slot_duration_minutes IS
  'Admin-configured reservation capacity for scheduled per-minute consultations; NULL means not eligible for scheduled booking.';
COMMENT ON COLUMN bookings.slot_duration_minutes IS
  'Immutable reservation duration snapshot for a scheduled consultation; legacy rows remain NULL and fail closed for rescheduling.';
COMMENT ON COLUMN bookings.provider_timezone IS
  'IANA timezone snapshot of the provider availability schedule used for this booking.';
