-- Provider-neutral Phase 1 payment domain with fixed Cashfree-primary / Razorpay-backup routing.
-- No gateway credentials or merchant configuration are stored in this schema.

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created','pending','authorized','captured','failed','cancelled','refund_pending','partially_refunded','refunded','needs_reconciliation')),
  idempotency_key text NOT NULL UNIQUE,
  captured_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id)
);

CREATE INDEX payments_customer_created_idx ON payments(customer_id, created_at DESC);
CREATE INDEX payments_status_created_idx ON payments(status, created_at);

CREATE TABLE payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  provider text NOT NULL CHECK (provider IN ('cashfree','razorpay')),
  provider_order_id text UNIQUE,
  provider_payment_id text UNIQUE,
  status text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created','pending','authorized','captured','failed','cancelled','unknown','needs_reconciliation')),
  failure_kind text CHECK (failure_kind IS NULL OR failure_kind IN ('provider_unavailable','customer_declined','validation','other')),
  idempotency_key text NOT NULL UNIQUE,
  request_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  response_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payment_attempts_payment_created_idx ON payment_attempts(payment_id, created_at DESC);
CREATE INDEX payment_attempts_provider_status_idx ON payment_attempts(provider, status, created_at DESC);
CREATE UNIQUE INDEX payment_attempts_one_unresolved_per_payment_idx
  ON payment_attempts(payment_id)
  WHERE status IN ('created','pending','authorized','unknown','needs_reconciliation');

CREATE TABLE payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider IN ('cashfree','razorpay')),
  provider_event_id text NOT NULL,
  payload_sha256 char(64) NOT NULL,
  payload jsonb NOT NULL,
  processing_status text NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','processed','failed','ignored')),
  processing_error_code text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  UNIQUE (provider, provider_event_id)
);

CREATE INDEX payment_webhook_events_pending_idx
  ON payment_webhook_events(received_at)
  WHERE processing_status IN ('received','failed');

CREATE TABLE payment_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  payment_attempt_id uuid REFERENCES payment_attempts(id) ON DELETE RESTRICT,
  provider text NOT NULL CHECK (provider IN ('cashfree','razorpay')),
  provider_refund_id text UNIQUE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created','pending','processed','failed','cancelled')),
  reason text NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE financial_ledger_entries
  ADD COLUMN payment_id uuid REFERENCES payments(id) ON DELETE RESTRICT;

CREATE INDEX financial_ledger_entries_payment_idx
  ON financial_ledger_entries(payment_id, created_at DESC)
  WHERE payment_id IS NOT NULL;

CREATE TABLE payment_gateway_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  primary_provider text NOT NULL DEFAULT 'cashfree' CHECK (primary_provider = 'cashfree'),
  backup_provider text NOT NULL DEFAULT 'razorpay' CHECK (backup_provider = 'razorpay'),
  cashfree_enabled boolean NOT NULL DEFAULT true,
  razorpay_enabled boolean NOT NULL DEFAULT true,
  automatic_failover_enabled boolean NOT NULL DEFAULT true,
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','live')),
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO payment_gateway_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Legacy payment_transactions remains untouched for compatibility; new payment flows use payments + payment_attempts.
