-- Phase 1 INR Wallet foundation.
-- Forward-only: legacy coin tables, booking snapshots and historical transactions are retained.
-- This migration creates new INR-denominated records; application cutover happens only after tests.

CREATE TABLE wallet_topup_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  display_name text NOT NULL,
  description text,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  is_active boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_topup_packages_active_idx
  ON wallet_topup_packages(is_active, amount_paise) WHERE is_active = true;

CREATE TABLE wallet_topup_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  package_id uuid NOT NULL REFERENCES wallet_topup_packages(id) ON DELETE RESTRICT,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','paid','failed','cancelled','refund_pending','partially_refunded','refunded','needs_reconciliation')),
  idempotency_key text NOT NULL UNIQUE,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_topup_orders_customer_idx ON wallet_topup_orders(customer_id, created_at DESC);
CREATE INDEX wallet_topup_orders_status_idx ON wallet_topup_orders(status, created_at);

-- A separate INR account is used for all new wallet activity. Legacy coin balances
-- are not converted or copied: no conversion ratio has been approved.
CREATE TABLE inr_wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  balance_paise bigint NOT NULL DEFAULT 0 CHECK (balance_paise >= 0),
  version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE inr_wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id uuid NOT NULL REFERENCES inr_wallets(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  direction text NOT NULL CHECK (direction IN ('credit','debit')),
  reason text NOT NULL CHECK (reason IN ('recharge','consultation_minute','consultation_fixed','refund','admin_adjustment','reversal')),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  balance_after_paise bigint NOT NULL CHECK (balance_after_paise >= 0),
  topup_order_id uuid REFERENCES wallet_topup_orders(id) ON DELETE RESTRICT,
  booking_id uuid REFERENCES bookings(id) ON DELETE RESTRICT,
  payment_id uuid REFERENCES payments(id) ON DELETE RESTRICT,
  idempotency_key text NOT NULL UNIQUE,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (reason = 'recharge' AND direction = 'credit' AND topup_order_id IS NOT NULL AND payment_id IS NOT NULL)
    OR (reason = 'consultation_minute' AND direction = 'debit' AND booking_id IS NOT NULL)
    OR (reason = 'consultation_fixed' AND direction = 'debit' AND booking_id IS NOT NULL)
    OR (reason IN ('refund','admin_adjustment','reversal'))
  )
);
CREATE INDEX inr_wallet_transactions_customer_created_idx
  ON inr_wallet_transactions(customer_id, created_at DESC);
CREATE INDEX inr_wallet_transactions_wallet_created_idx
  ON inr_wallet_transactions(wallet_id, created_at DESC);
CREATE INDEX inr_wallet_transactions_booking_idx
  ON inr_wallet_transactions(booking_id, created_at DESC) WHERE booking_id IS NOT NULL;
CREATE UNIQUE INDEX inr_wallet_transactions_recharge_once_idx
  ON inr_wallet_transactions(topup_order_id)
  WHERE reason = 'recharge' AND topup_order_id IS NOT NULL;

-- Extend the provider-neutral payment record for INR wallet top-ups while
-- retaining legacy coin_purchase references for historical reconciliation.
ALTER TABLE payments
  ADD COLUMN wallet_topup_order_id uuid REFERENCES wallet_topup_orders(id) ON DELETE RESTRICT;
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_purpose_check;
ALTER TABLE payments ADD CONSTRAINT payments_purpose_allowed_check
  CHECK (purpose IN ('booking','coin_purchase','wallet_topup'));
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_purpose_reference_check;
ALTER TABLE payments ADD CONSTRAINT payments_purpose_reference_check CHECK (
  (purpose = 'booking' AND booking_id IS NOT NULL AND coin_purchase_order_id IS NULL AND wallet_topup_order_id IS NULL)
  OR
  (purpose = 'coin_purchase' AND booking_id IS NULL AND coin_purchase_order_id IS NOT NULL AND wallet_topup_order_id IS NULL)
  OR
  (purpose = 'wallet_topup' AND booking_id IS NULL AND coin_purchase_order_id IS NULL AND wallet_topup_order_id IS NOT NULL)
);
CREATE UNIQUE INDEX payments_wallet_topup_unique_idx
  ON payments(wallet_topup_order_id) WHERE wallet_topup_order_id IS NOT NULL;

-- New INR pricing records for the two approved consultation methods.
CREATE TABLE consultation_inr_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  pandit_profile_id uuid REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  consultation_mode text NOT NULL CHECK (consultation_mode IN ('video','audio','chat')),
  pricing_method text NOT NULL CHECK (pricing_method IN ('per_minute','fixed_duration')),
  price_paise bigint NOT NULL CHECK (price_paise > 0),
  fixed_duration_minutes integer,
  is_active boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (pricing_method = 'per_minute' AND fixed_duration_minutes IS NULL)
    OR
    (pricing_method = 'fixed_duration' AND fixed_duration_minutes IS NOT NULL AND fixed_duration_minutes > 0)
  )
);
CREATE INDEX consultation_inr_rates_lookup_idx
  ON consultation_inr_rates(service_id, pandit_profile_id, consultation_mode, is_active);
CREATE UNIQUE INDEX consultation_inr_rates_scope_unique_idx
  ON consultation_inr_rates(service_id, COALESCE(pandit_profile_id, '00000000-0000-0000-0000-000000000000'::uuid), consultation_mode);

-- New bookings get immutable INR pricing snapshots. Legacy coin columns stay
-- untouched for audit/history and old rows are not backfilled or converted.
ALTER TABLE bookings
  ADD COLUMN inr_rate_id uuid REFERENCES consultation_inr_rates(id) ON DELETE RESTRICT,
  ADD COLUMN inr_rate_snapshot jsonb;

ALTER TABLE consultation_coin_sessions
  ADD COLUMN inr_rate_snapshot jsonb;

-- INR wallet ledger is append-only. Corrections must be compensating entries.
CREATE OR REPLACE FUNCTION prevent_inr_wallet_transaction_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'INR wallet ledger entries are immutable; create a compensating entry.'
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER inr_wallet_transactions_immutable
BEFORE UPDATE OR DELETE ON inr_wallet_transactions
FOR EACH ROW EXECUTE FUNCTION prevent_inr_wallet_transaction_mutation();

COMMENT ON TABLE inr_wallets IS 'INR wallet accounts for new Phase 1 rupee-denominated wallet activity; no coin conversion.';
COMMENT ON TABLE inr_wallet_transactions IS 'Append-only INR wallet ledger; all monetary values are integer paise.';
COMMENT ON TABLE wallet_topup_orders IS 'INR wallet recharge orders; credit only after exact captured payment verification.';
COMMENT ON TABLE consultation_inr_rates IS 'Admin-configured INR per-minute or fixed-price/fixed-duration consultation pricing.';
