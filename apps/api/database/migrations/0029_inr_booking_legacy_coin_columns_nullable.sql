-- Permit new INR-priced consultation bookings without creating fake coin snapshots.
-- Historical coin booking snapshots remain unchanged and are not converted.
ALTER TABLE bookings
  ALTER COLUMN coin_rate_id DROP NOT NULL,
  ALTER COLUMN coin_rate_snapshot DROP NOT NULL,
  ALTER COLUMN minimum_start_balance_coins DROP NOT NULL;

COMMENT ON COLUMN bookings.coin_rate_id IS
  'Legacy coin rate reference. NULL for new INR-priced bookings; historical values are retained.';
COMMENT ON COLUMN bookings.coin_rate_snapshot IS
  'Legacy immutable coin rate snapshot. NULL for new INR-priced bookings; historical values are retained.';
COMMENT ON COLUMN bookings.minimum_start_balance_coins IS
  'Legacy minimum coin balance. NULL for new INR-priced bookings; historical values are retained.';
