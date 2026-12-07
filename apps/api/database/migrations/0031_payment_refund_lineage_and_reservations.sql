-- Forward-only INR refund safety foundation.
-- Preserve historical refund rows and all original payment/attempt records.
-- New refunds must bind to the exact captured provider attempt and reserve against its capture.

-- Wallet top-ups are payments without a consultation booking.
ALTER TABLE payments ALTER COLUMN booking_id DROP NOT NULL;

-- A capture amount is recorded only after server-side provider verification.
-- Do not backfill historical captures from the requested payment amount.
ALTER TABLE payments
  ADD COLUMN captured_amount_paise bigint,
  ADD CONSTRAINT payments_captured_amount_positive_check
    CHECK (captured_amount_paise IS NULL OR captured_amount_paise > 0),
  ADD CONSTRAINT payments_capture_state_check
    CHECK (captured_amount_paise IS NULL OR status IN ('captured','refund_pending','partially_refunded','refunded'));

ALTER TABLE payment_refunds
  DROP CONSTRAINT IF EXISTS payment_refunds_status_check;
ALTER TABLE payment_refunds
  ADD CONSTRAINT payment_refunds_status_check
    CHECK (status IN ('created','pending','needs_reconciliation','processed','failed','cancelled'));

ALTER TABLE payment_refunds
  ADD COLUMN currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  ADD COLUMN captured_amount_snapshot_paise bigint,
  ADD COLUMN original_provider_order_id text,
  ADD COLUMN original_provider_payment_id text,
  ADD COLUMN requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN approved_at timestamptz,
  ADD COLUMN provider_response jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN processed_at timestamptz,
  ADD COLUMN reconciliation_required_at timestamptz;

CREATE INDEX payment_refunds_payment_status_idx
  ON payment_refunds(payment_id, status, created_at);

CREATE INDEX payment_refunds_pending_reconciliation_idx
  ON payment_refunds(updated_at)
  WHERE status IN ('created','pending','needs_reconciliation');

CREATE OR REPLACE FUNCTION enforce_payment_refund_lineage_and_cap()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_payment payments%ROWTYPE;
  v_attempt payment_attempts%ROWTYPE;
  v_reserved bigint;
BEGIN
  -- The payment row is the serialization lock for every refund reservation.
  SELECT * INTO v_payment
  FROM payments
  WHERE id = NEW.payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund payment does not exist.' USING ERRCODE = '23503';
  END IF;

  IF NEW.currency <> 'INR' THEN
    RAISE EXCEPTION 'Only INR refunds are supported.' USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.payment_id <> OLD.payment_id
       OR NEW.payment_attempt_id IS DISTINCT FROM OLD.payment_attempt_id
       OR NEW.provider <> OLD.provider
       OR NEW.amount_paise <> OLD.amount_paise
       OR NEW.currency <> OLD.currency
       OR NEW.captured_amount_snapshot_paise IS DISTINCT FROM OLD.captured_amount_snapshot_paise
       OR NEW.original_provider_order_id IS DISTINCT FROM OLD.original_provider_order_id
       OR NEW.original_provider_payment_id IS DISTINCT FROM OLD.original_provider_payment_id
       OR NEW.idempotency_key <> OLD.idempotency_key THEN
      RAISE EXCEPTION 'Refund amount and original payment lineage are immutable.' USING ERRCODE = '55000';
    END IF;
  END IF;

  IF NEW.status IN ('created','pending','needs_reconciliation','processed') THEN
    IF v_payment.status NOT IN ('captured','refund_pending','partially_refunded','refunded')
       OR v_payment.captured_amount_paise IS NULL THEN
      RAISE EXCEPTION 'Refund requires a verified captured payment amount.' USING ERRCODE = '23514';
    END IF;

    IF NEW.payment_attempt_id IS NULL THEN
      RAISE EXCEPTION 'Refund must reference the original captured payment attempt.' USING ERRCODE = '23514';
    END IF;

    SELECT * INTO v_attempt
    FROM payment_attempts
    WHERE id = NEW.payment_attempt_id
      AND payment_id = NEW.payment_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_attempt.status <> 'captured'
       OR v_attempt.provider <> NEW.provider
       OR v_attempt.provider_order_id IS NULL
       OR v_attempt.provider_payment_id IS NULL THEN
      RAISE EXCEPTION 'Refund provider lineage does not match a captured attempt.' USING ERRCODE = '23514';
    END IF;

    IF NEW.captured_amount_snapshot_paise IS DISTINCT FROM v_payment.captured_amount_paise
       OR NEW.original_provider_order_id IS DISTINCT FROM v_attempt.provider_order_id
       OR NEW.original_provider_payment_id IS DISTINCT FROM v_attempt.provider_payment_id THEN
      RAISE EXCEPTION 'Refund capture snapshot does not match the original provider payment.' USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(SUM(amount_paise),0) INTO v_reserved
    FROM payment_refunds
    WHERE payment_id = NEW.payment_id
      AND status IN ('created','pending','needs_reconciliation','processed')
      AND (TG_OP <> 'UPDATE' OR id <> NEW.id);

    IF v_reserved + NEW.amount_paise > v_payment.captured_amount_paise THEN
      RAISE EXCEPTION 'Refund reservations exceed the confirmed captured amount.' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER payment_refunds_lineage_cap_guard
BEFORE INSERT OR UPDATE ON payment_refunds
FOR EACH ROW EXECUTE FUNCTION enforce_payment_refund_lineage_and_cap();

COMMENT ON COLUMN payments.captured_amount_paise IS
  'Exact INR amount verified as captured by the original provider; required before refund.';
COMMENT ON TABLE payment_refunds IS
  'Refund reservations are bound to the original captured provider attempt; pending and processed amounts count against capture.';

-- Capture facts are immutable after first verification.
CREATE OR REPLACE FUNCTION prevent_verified_capture_snapshot_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.captured_amount_paise IS NOT NULL
     AND NEW.captured_amount_paise IS DISTINCT FROM OLD.captured_amount_paise THEN
    RAISE EXCEPTION 'Verified captured amount is immutable.' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER payments_capture_snapshot_immutable
BEFORE UPDATE OF captured_amount_paise ON payments
FOR EACH ROW EXECUTE FUNCTION prevent_verified_capture_snapshot_mutation();

CREATE OR REPLACE FUNCTION prevent_captured_attempt_lineage_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'captured'
     AND (NEW.payment_id <> OLD.payment_id
       OR NEW.provider <> OLD.provider
       OR NEW.provider_order_id IS DISTINCT FROM OLD.provider_order_id
       OR NEW.provider_payment_id IS DISTINCT FROM OLD.provider_payment_id) THEN
    RAISE EXCEPTION 'Captured provider payment lineage is immutable.' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER payment_attempt_captured_lineage_immutable
BEFORE UPDATE ON payment_attempts
FOR EACH ROW EXECUTE FUNCTION prevent_captured_attempt_lineage_mutation();
