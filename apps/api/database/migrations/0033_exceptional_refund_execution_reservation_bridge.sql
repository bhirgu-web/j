-- Forward-only bridge between a Super Admin-approved exceptional consultation claim
-- and the provider refund reservation. This does not call a payment provider.
-- The approved case reserves capture before linking; after linking, its unique
-- payment_refunds row carries the reservation so the same amount is never counted twice.

ALTER TABLE payment_refunds
  ADD COLUMN exceptional_case_id uuid
    REFERENCES exceptional_consultation_refund_cases(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX payment_refunds_exceptional_case_unique_idx
  ON payment_refunds(exceptional_case_id)
  WHERE exceptional_case_id IS NOT NULL;

CREATE OR REPLACE FUNCTION enforce_payment_refund_lineage_and_cap()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_payment payments%ROWTYPE;
  v_attempt payment_attempts%ROWTYPE;
  v_case exceptional_consultation_refund_cases%ROWTYPE;
  v_reserved bigint;
BEGIN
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
       OR NEW.idempotency_key <> OLD.idempotency_key
       OR NEW.exceptional_case_id IS DISTINCT FROM OLD.exceptional_case_id THEN
      RAISE EXCEPTION 'Refund amount and original payment lineage are immutable.' USING ERRCODE = '55000';
    END IF;
  END IF;

  IF NEW.exceptional_case_id IS NOT NULL THEN
    SELECT * INTO v_case
    FROM exceptional_consultation_refund_cases
    WHERE id = NEW.exceptional_case_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_case.status NOT IN ('approved','partially_approved')
       OR v_case.payment_id <> NEW.payment_id
       OR v_case.payment_attempt_id <> NEW.payment_attempt_id
       OR v_case.original_provider <> NEW.provider
       OR v_case.original_provider_order_id IS DISTINCT FROM NEW.original_provider_order_id
       OR v_case.original_provider_payment_id IS DISTINCT FROM NEW.original_provider_payment_id
       OR v_case.captured_amount_snapshot_paise IS DISTINCT FROM NEW.captured_amount_snapshot_paise
       OR v_case.approved_amount_paise <> NEW.amount_paise THEN
      RAISE EXCEPTION 'Exceptional refund must exactly match a final Super Admin approval and its original provider lineage.' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.status IN ('created','pending','needs_reconciliation','processed')
     OR NEW.exceptional_case_id IS NOT NULL THEN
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

    -- A linked exceptional case is represented by this refund row, not also by
    -- the case reservation. Unlinked approved cases remain reserved.
    SELECT
      COALESCE((
        SELECT SUM(amount_paise)
        FROM payment_refunds
        WHERE payment_id = NEW.payment_id
          AND (status IN ('created','pending','needs_reconciliation','processed')
               OR exceptional_case_id IS NOT NULL)
          AND (TG_OP <> 'UPDATE' OR id <> NEW.id)
      ),0)
      +
      COALESCE((
        SELECT SUM(approved_amount_paise)
        FROM exceptional_consultation_refund_cases c
        WHERE c.payment_id = NEW.payment_id
          AND c.status IN ('approved','partially_approved')
          AND c.id IS DISTINCT FROM NEW.exceptional_case_id
          AND NOT EXISTS (
            SELECT 1 FROM payment_refunds r
            WHERE r.exceptional_case_id = c.id
          )
      ),0)
    INTO v_reserved;

    IF v_reserved + NEW.amount_paise > v_payment.captured_amount_paise THEN
      RAISE EXCEPTION 'Refund reservations exceed the confirmed captured amount.' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON COLUMN payment_refunds.exceptional_case_id IS
  'Optional unique link to a Super Admin-approved spent-consultation claim. The approved case reservation transfers to this refund row without double counting; the link and lineage are immutable.';
