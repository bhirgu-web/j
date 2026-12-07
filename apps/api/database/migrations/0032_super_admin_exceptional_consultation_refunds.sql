-- Forward-only exceptional review workflow for already-consumed consultation charges.
-- This records Super Admin decisions only; it does NOT execute a gateway refund.
-- Original payment and append-only wallet ledger records remain immutable.

CREATE TABLE exceptional_consultation_refund_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  payment_attempt_id uuid NOT NULL REFERENCES payment_attempts(id) ON DELETE RESTRICT,
  original_provider text NOT NULL CHECK (original_provider IN ('cashfree','razorpay')),
  original_provider_order_id text NOT NULL,
  original_provider_payment_id text NOT NULL,
  captured_amount_snapshot_paise bigint NOT NULL CHECK (captured_amount_snapshot_paise > 0),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  consultation_transaction_id uuid NOT NULL REFERENCES inr_wallet_transactions(id) ON DELETE RESTRICT,
  requested_amount_paise bigint NOT NULL CHECK (requested_amount_paise > 0),
  approved_amount_paise bigint NOT NULL DEFAULT 0 CHECK (approved_amount_paise >= 0),
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 10 AND 4000),
  evidence_reference text NOT NULL CHECK (length(trim(evidence_reference)) BETWEEN 3 AND 1000),
  funding_linkage_evidence text NOT NULL CHECK (length(trim(funding_linkage_evidence)) BETWEEN 10 AND 2000),
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','in_review','approved','partially_approved','rejected')),
  submitted_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  review_reason text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (approved_amount_paise <= requested_amount_paise),
  CHECK (
    (status IN ('submitted','in_review') AND reviewed_by IS NULL AND reviewed_at IS NULL AND approved_amount_paise = 0)
    OR
    (status = 'approved' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND approved_amount_paise = requested_amount_paise)
    OR
    (status = 'partially_approved' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND approved_amount_paise > 0 AND approved_amount_paise < requested_amount_paise)
    OR
    (status = 'rejected' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND approved_amount_paise = 0)
  )
);

CREATE INDEX exceptional_consultation_refund_cases_queue_idx
  ON exceptional_consultation_refund_cases(status, created_at DESC);
CREATE INDEX exceptional_consultation_refund_cases_customer_idx
  ON exceptional_consultation_refund_cases(customer_id, created_at DESC);
CREATE UNIQUE INDEX exceptional_consultation_refund_cases_active_payment_idx
  ON exceptional_consultation_refund_cases(payment_id,booking_id)
  WHERE status IN ('submitted','in_review');

CREATE OR REPLACE FUNCTION guard_exceptional_consultation_refund_case()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_txn inr_wallet_transactions%ROWTYPE;
  v_booking_customer_id uuid;
  v_payment payments%ROWTYPE;
  v_attempt payment_attempts%ROWTYPE;
  v_consultation_total bigint;
  v_booking_reserved bigint;
  v_claim_amount bigint;
  v_reserved bigint;
  v_role boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO v_txn FROM inr_wallet_transactions
      WHERE id = NEW.consultation_transaction_id FOR SHARE;
    IF NOT FOUND OR v_txn.customer_id <> NEW.customer_id
       OR v_txn.direction <> 'debit'
       OR v_txn.reason NOT IN ('consultation_minute','consultation_fixed')
       OR v_txn.booking_id IS DISTINCT FROM NEW.booking_id THEN
      RAISE EXCEPTION 'Exceptional case must reference the same customer\x27s consultation debit.' USING ERRCODE = '23514';
    END IF;

    -- Keep lock order consistent with the decision path: payment, then booking.
    PERFORM 1 FROM payments WHERE id=NEW.payment_id FOR UPDATE;
    SELECT customer_id INTO v_booking_customer_id FROM bookings
      WHERE id=NEW.booking_id FOR UPDATE;
    IF NOT FOUND OR v_booking_customer_id <> NEW.customer_id THEN
      RAISE EXCEPTION 'Exceptional claim booking must belong to the same customer.' USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(SUM(amount_paise),0) INTO v_consultation_total
      FROM inr_wallet_transactions
      WHERE customer_id=NEW.customer_id AND booking_id=NEW.booking_id
        AND direction='debit' AND reason IN ('consultation_minute','consultation_fixed');
    SELECT COALESCE(SUM(
      CASE WHEN status IN ('submitted','in_review') THEN requested_amount_paise
           ELSE approved_amount_paise END
    ),0) INTO v_booking_reserved
      FROM exceptional_consultation_refund_cases
      WHERE booking_id=NEW.booking_id
        AND status IN ('submitted','in_review','approved','partially_approved');
    IF NEW.requested_amount_paise + v_booking_reserved > v_consultation_total THEN
      RAISE EXCEPTION 'Exceptional claims for this booking exceed its total consultation debits.' USING ERRCODE = '23514';
    END IF;

    SELECT * INTO v_payment FROM payments
      WHERE id = NEW.payment_id FOR UPDATE;
    IF NOT FOUND OR v_payment.customer_id <> NEW.customer_id
       OR v_payment.purpose <> 'wallet_topup'
       OR v_payment.currency <> 'INR'
       OR v_payment.status NOT IN ('captured','refund_pending','partially_refunded','refunded')
       OR v_payment.captured_amount_paise IS NULL
       OR NEW.captured_amount_snapshot_paise <> v_payment.captured_amount_paise THEN
      RAISE EXCEPTION 'Exceptional case must reference a verified captured INR wallet recharge.' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO v_attempt FROM payment_attempts
      WHERE id = NEW.payment_attempt_id AND payment_id = NEW.payment_id FOR SHARE;
    IF NOT FOUND OR v_attempt.status <> 'captured'
       OR v_attempt.provider NOT IN ('cashfree','razorpay')
       OR v_attempt.provider <> NEW.original_provider
       OR v_attempt.provider_order_id IS DISTINCT FROM NEW.original_provider_order_id
       OR v_attempt.provider_payment_id IS DISTINCT FROM NEW.original_provider_payment_id
       OR v_attempt.provider_order_id IS NULL OR v_attempt.provider_payment_id IS NULL THEN
      RAISE EXCEPTION 'Exceptional case must snapshot the original captured provider attempt.' USING ERRCODE = '23514';
    END IF;
    NEW.updated_by := NEW.submitted_by;
    IF NEW.status <> 'submitted' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL THEN
      RAISE EXCEPTION 'New exceptional cases must enter submitted state.' USING ERRCODE = '23514';
    END IF;
    INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    VALUES (
      NEW.submitted_by,
      'exceptional_consultation_refund_case.submitted',
      'exceptional_consultation_refund_case',
      NEW.id::text,
      jsonb_build_object(
        'requested_amount_paise', NEW.requested_amount_paise,
        'payment_id', NEW.payment_id,
        'payment_attempt_id', NEW.payment_attempt_id,
        'booking_id', NEW.booking_id,
        'consultation_transaction_id', NEW.consultation_transaction_id
      )
    );
    RETURN NEW;
  END IF;

  IF OLD.status IN ('approved','partially_approved','rejected') THEN
    RAISE EXCEPTION 'A final Super Admin decision is immutable; create a separately audited follow-up case.' USING ERRCODE = '55000';
  END IF;

  IF NEW.customer_id <> OLD.customer_id
     OR NEW.payment_id <> OLD.payment_id
     OR NEW.payment_attempt_id <> OLD.payment_attempt_id
     OR NEW.original_provider <> OLD.original_provider
     OR NEW.original_provider_order_id <> OLD.original_provider_order_id
     OR NEW.original_provider_payment_id <> OLD.original_provider_payment_id
     OR NEW.captured_amount_snapshot_paise <> OLD.captured_amount_snapshot_paise
     OR NEW.booking_id <> OLD.booking_id
     OR NEW.consultation_transaction_id <> OLD.consultation_transaction_id
     OR NEW.requested_amount_paise <> OLD.requested_amount_paise
     OR NEW.reason <> OLD.reason
     OR NEW.evidence_reference <> OLD.evidence_reference
     OR NEW.funding_linkage_evidence <> OLD.funding_linkage_evidence
     OR NEW.submitted_by <> OLD.submitted_by THEN
    RAISE EXCEPTION 'Exceptional case evidence and source references are immutable.' USING ERRCODE = '55000';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
     OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
     OR NEW.approved_amount_paise IS DISTINCT FROM OLD.approved_amount_paise
     OR NEW.review_reason IS DISTINCT FROM OLD.review_reason
     OR NEW.updated_by IS DISTINCT FROM OLD.updated_by THEN
    IF NEW.status = 'in_review' AND OLD.status = 'submitted'
       AND NEW.reviewed_by IS NULL AND NEW.reviewed_at IS NULL
       AND NEW.approved_amount_paise = 0 AND NEW.review_reason IS NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM user_roles ur
        JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = NEW.updated_by AND r.code IN ('admin','super_admin')
      ) INTO v_role;
      IF NOT v_role THEN
        RAISE EXCEPTION 'Only an Admin may escalate an exceptional consultation claim.' USING ERRCODE = '42501';
      END IF;
    ELSE
      SELECT EXISTS (
        SELECT 1 FROM user_roles ur
        JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = NEW.updated_by AND r.code = 'super_admin'
      ) INTO v_role;
      IF NOT v_role THEN
        RAISE EXCEPTION 'Only a Super Admin may update an exceptional consultation refund case.' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
     OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
     OR NEW.approved_amount_paise IS DISTINCT FROM OLD.approved_amount_paise
     OR NEW.review_reason IS DISTINCT FROM OLD.review_reason THEN
    IF NEW.status NOT IN ('approved','partially_approved','rejected','in_review') THEN
      RAISE EXCEPTION 'Invalid exceptional review transition.' USING ERRCODE = '23514';
    END IF;
    IF NEW.status IN ('approved','partially_approved','rejected') THEN
      IF NEW.reviewed_by IS NULL OR NEW.reviewed_by <> NEW.updated_by OR NEW.reviewed_at IS NULL
         OR NEW.review_reason IS NULL OR length(trim(NEW.review_reason)) < 10 THEN
        RAISE EXCEPTION 'A Super Admin decision requires reviewer, timestamp and reason.' USING ERRCODE = '23514';
      END IF;
      -- Serialize decisions against both the original payment capture and this booking's
      -- consultation-debit ceiling before computing aggregate reservations.
      PERFORM 1 FROM payments WHERE id=NEW.payment_id FOR UPDATE;
      PERFORM 1 FROM bookings WHERE id=NEW.booking_id FOR UPDATE;
      SELECT COALESCE(SUM(
        CASE WHEN status IN ('submitted','in_review') THEN requested_amount_paise
             ELSE approved_amount_paise END
      ),0) INTO v_booking_reserved
        FROM exceptional_consultation_refund_cases
        WHERE booking_id=NEW.booking_id
          AND status IN ('submitted','in_review','approved','partially_approved')
          AND id <> NEW.id;
      SELECT COALESCE(SUM(amount_paise),0) INTO v_consultation_total
        FROM inr_wallet_transactions
        WHERE customer_id=NEW.customer_id AND booking_id=NEW.booking_id
          AND direction='debit' AND reason IN ('consultation_minute','consultation_fixed');
      v_claim_amount := NEW.requested_amount_paise;
      IF NEW.status IN ('approved','partially_approved') THEN
        v_claim_amount := NEW.approved_amount_paise;
      ELSIF NEW.status = 'rejected' THEN
        v_claim_amount := 0;
      END IF;
      IF v_booking_reserved + v_claim_amount > v_consultation_total THEN
        RAISE EXCEPTION 'Exceptional claims for this booking exceed its total consultation debits.' USING ERRCODE = '23514';
      END IF;

      SELECT
        COALESCE((
          SELECT SUM(amount_paise) FROM payment_refunds
          WHERE payment_id = NEW.payment_id
            AND status IN ('created','pending','needs_reconciliation','processed')
        ),0)
        +
        COALESCE((
          SELECT SUM(approved_amount_paise) FROM exceptional_consultation_refund_cases
          WHERE payment_id = NEW.payment_id
            AND status IN ('approved','partially_approved')
            AND id <> NEW.id
        ),0)
      INTO v_reserved;
      IF v_reserved + NEW.approved_amount_paise > NEW.captured_amount_snapshot_paise THEN
        RAISE EXCEPTION 'Approved exceptional amount exceeds unreserved verified capture.' USING ERRCODE = '23514';
      END IF;
      SELECT EXISTS (
        SELECT 1 FROM user_roles ur
        JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = NEW.reviewed_by AND r.code = 'super_admin'
      ) INTO v_role;
      IF NOT v_role THEN
        RAISE EXCEPTION 'Only a Super Admin may decide an exceptional consultation refund.' USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.approved_amount_paise <> 0 THEN
      RAISE EXCEPTION 'In-review state cannot contain a final decision.' USING ERRCODE = '23514';
    END IF;
  END IF;
  NEW.updated_at := now();
  INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  VALUES (
    NEW.updated_by,
    CASE WHEN NEW.status IS DISTINCT FROM OLD.status THEN 'exceptional_consultation_refund_case.' || NEW.status ELSE 'exceptional_consultation_refund_case.updated' END,
    'exceptional_consultation_refund_case',
    NEW.id::text,
    jsonb_build_object(
      'status', NEW.status,
      'requested_amount_paise', NEW.requested_amount_paise,
      'approved_amount_paise', NEW.approved_amount_paise,
      'payment_id', NEW.payment_id,
      'payment_attempt_id', NEW.payment_attempt_id,
      'booking_id', NEW.booking_id,
      'consultation_transaction_id', NEW.consultation_transaction_id,
      'review_reason', NEW.review_reason
    )
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER exceptional_consultation_refund_case_guard
BEFORE INSERT OR UPDATE ON exceptional_consultation_refund_cases
FOR EACH ROW EXECUTE FUNCTION guard_exceptional_consultation_refund_case();

COMMENT ON TABLE exceptional_consultation_refund_cases IS
  'Manual Super Admin-only exception review for non-tangible consultation debits. Captures the original provider attempt; decisions do not execute refunds.';
