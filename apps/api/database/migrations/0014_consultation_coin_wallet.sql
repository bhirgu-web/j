-- Phase 1 consultation coin wallet. Coins are integer units; INR product/service checkout stays separate.
-- No coin expiry or conversion ratio is imposed by this schema.

CREATE TABLE coin_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  display_name text NOT NULL,
  description text,
  coin_amount bigint NOT NULL CHECK (coin_amount > 0),
  price_paise bigint NOT NULL CHECK (price_paise > 0),
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  is_active boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX coin_packages_active_idx ON coin_packages(is_active, price_paise) WHERE is_active = true;

CREATE TABLE coin_purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  coin_package_id uuid NOT NULL REFERENCES coin_packages(id) ON DELETE RESTRICT,
  coin_amount bigint NOT NULL CHECK (coin_amount > 0),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','paid','failed','cancelled','refund_pending','refunded')),
  idempotency_key text NOT NULL UNIQUE,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX coin_purchase_orders_customer_idx ON coin_purchase_orders(customer_id, created_at DESC);
CREATE INDEX coin_purchase_orders_status_idx ON coin_purchase_orders(status, created_at);

-- Existing payment infrastructure now supports either a booking payment or a wallet top-up.
ALTER TABLE payments ALTER COLUMN booking_id DROP NOT NULL;
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_booking_id_key;
ALTER TABLE payments ADD COLUMN purpose text NOT NULL DEFAULT 'booking'
  CHECK (purpose IN ('booking','coin_purchase'));
ALTER TABLE payments ADD COLUMN coin_purchase_order_id uuid REFERENCES coin_purchase_orders(id) ON DELETE RESTRICT;
ALTER TABLE payments ADD CONSTRAINT payments_purpose_reference_check CHECK (
  (purpose = 'booking' AND booking_id IS NOT NULL AND coin_purchase_order_id IS NULL)
  OR
  (purpose = 'coin_purchase' AND booking_id IS NULL AND coin_purchase_order_id IS NOT NULL)
);
CREATE UNIQUE INDEX payments_booking_unique_idx ON payments(booking_id) WHERE booking_id IS NOT NULL;
CREATE UNIQUE INDEX payments_coin_purchase_unique_idx ON payments(coin_purchase_order_id) WHERE coin_purchase_order_id IS NOT NULL;

CREATE TABLE coin_wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  balance_coins bigint NOT NULL DEFAULT 0 CHECK (balance_coins >= 0),
  version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE coin_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id uuid NOT NULL REFERENCES coin_wallets(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  direction text NOT NULL CHECK (direction IN ('credit','debit')),
  reason text NOT NULL CHECK (reason IN ('purchase','consultation_spend','refund','admin_adjustment','reversal')),
  amount_coins bigint NOT NULL CHECK (amount_coins > 0),
  balance_after bigint NOT NULL CHECK (balance_after >= 0),
  coin_purchase_order_id uuid REFERENCES coin_purchase_orders(id) ON DELETE RESTRICT,
  booking_id uuid REFERENCES bookings(id) ON DELETE RESTRICT,
  payment_id uuid REFERENCES payments(id) ON DELETE RESTRICT,
  idempotency_key text NOT NULL UNIQUE,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (reason = 'purchase' AND direction = 'credit' AND coin_purchase_order_id IS NOT NULL AND payment_id IS NOT NULL)
    OR (reason = 'consultation_spend' AND direction = 'debit' AND booking_id IS NOT NULL)
    OR (reason IN ('refund','admin_adjustment','reversal'))
  )
);
CREATE INDEX coin_transactions_customer_created_idx ON coin_transactions(customer_id, created_at DESC);
CREATE INDEX coin_transactions_wallet_created_idx ON coin_transactions(wallet_id, created_at DESC);
CREATE UNIQUE INDEX coin_transactions_purchase_once_idx
  ON coin_transactions(coin_purchase_order_id) WHERE reason = 'purchase' AND coin_purchase_order_id IS NOT NULL;
CREATE INDEX coin_transactions_booking_idx ON coin_transactions(booking_id, created_at DESC) WHERE booking_id IS NOT NULL;

-- Configurable rates only; actual billing units and amounts are set by authorized Admin later.
CREATE TABLE consultation_coin_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  pandit_profile_id uuid REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  consultation_mode text NOT NULL CHECK (consultation_mode IN ('video','audio','chat')),
  billing_unit text NOT NULL,
  coins_per_unit bigint NOT NULL CHECK (coins_per_unit > 0),
  minimum_start_balance_coins bigint NOT NULL CHECK (minimum_start_balance_coins > 0),
  warning_before_end_seconds integer NOT NULL DEFAULT 60 CHECK (warning_before_end_seconds = 60),
  is_active boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consultation_coin_rates_lookup_idx
  ON consultation_coin_rates(service_id, pandit_profile_id, consultation_mode, is_active);

CREATE TABLE consultation_coin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  pandit_profile_id uuid NOT NULL REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  consultation_mode text NOT NULL CHECK (consultation_mode IN ('video','audio','chat')),
  rate_snapshot jsonb NOT NULL,
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','active','ended','interrupted','reconciliation_required')),
  started_at timestamptz,
  ended_at timestamptz,
  stop_reason text CHECK (stop_reason IS NULL OR stop_reason IN ('balance_exhausted','customer_ended','pandit_ended','admin_ended','technical_failure')),
  warning_sent_at timestamptz,
  last_billed_at timestamptz,
  version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consultation_coin_sessions_active_idx ON consultation_coin_sessions(status, updated_at) WHERE status IN ('active','reconciliation_required');
