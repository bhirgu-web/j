ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS consultation_mode text
    CHECK (consultation_mode IS NULL OR consultation_mode IN ('video','audio','chat')),
  ADD COLUMN IF NOT EXISTS coin_rate_id uuid REFERENCES consultation_coin_rates(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS coin_rate_snapshot jsonb,
  ADD COLUMN IF NOT EXISTS minimum_start_balance_coins bigint
    CHECK (minimum_start_balance_coins IS NULL OR minimum_start_balance_coins > 0);

CREATE INDEX IF NOT EXISTS bookings_consultation_mode_status_idx
  ON bookings(consultation_mode,status) WHERE consultation_mode IS NOT NULL;
