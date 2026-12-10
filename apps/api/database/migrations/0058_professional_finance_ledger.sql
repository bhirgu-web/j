-- Provider-neutral professional earning and settlement ledger foundation.
-- Existing Pandit finance tables remain authoritative for historical records.
-- This migration creates no earnings, no valuation, and no payout automatically.
-- Jyotishi financial operations remain disabled until approved commercial policy,
-- provider-aware billing, permissions, and application workflows are implemented.

CREATE TABLE professional_earning_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_type text NOT NULL CHECK (provider_type IN ('pandit','jyotishi')),
  pandit_profile_id uuid REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  jyotishi_profile_id uuid REFERENCES jyotishi_profiles(id) ON DELETE RESTRICT,
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE RESTRICT,
  consultation_session_id uuid NOT NULL UNIQUE REFERENCES consultation_coin_sessions(id) ON DELETE RESTRICT,
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  gross_amount_paise bigint CHECK (gross_amount_paise IS NULL OR gross_amount_paise >= 0),
  professional_amount_paise bigint CHECK (professional_amount_paise IS NULL OR professional_amount_paise >= 0),
  platform_commission_paise bigint CHECK (platform_commission_paise IS NULL OR platform_commission_paise >= 0),
  tax_withheld_paise bigint CHECK (tax_withheld_paise IS NULL OR tax_withheld_paise >= 0),
  policy_version text,
  status text NOT NULL DEFAULT 'policy_pending'
    CHECK (status IN ('policy_pending','eligible','held','settled','reversed')),
  hold_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT professional_earning_provider_identity_check CHECK (
    (provider_type='pandit' AND pandit_profile_id IS NOT NULL AND jyotishi_profile_id IS NULL)
    OR
    (provider_type='jyotishi' AND pandit_profile_id IS NULL AND jyotishi_profile_id IS NOT NULL)
  ),
  CONSTRAINT professional_earning_policy_check CHECK (
    status <> 'eligible'
    OR (
      gross_amount_paise IS NOT NULL
      AND professional_amount_paise IS NOT NULL
      AND platform_commission_paise IS NOT NULL
      AND tax_withheld_paise IS NOT NULL
      AND policy_version IS NOT NULL
    )
  )
);

CREATE INDEX professional_earning_provider_status_idx
  ON professional_earning_entries(provider_type, status, created_at DESC);
CREATE INDEX professional_earning_pandit_status_idx
  ON professional_earning_entries(pandit_profile_id, status, created_at DESC)
  WHERE provider_type='pandit';
CREATE INDEX professional_earning_jyotishi_status_idx
  ON professional_earning_entries(jyotishi_profile_id, status, created_at DESC)
  WHERE provider_type='jyotishi';

-- Enforce that the earning provider, booking and session are the same professional.
CREATE OR REPLACE FUNCTION validate_professional_earning_identity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  booking_provider text;
  booking_pandit uuid;
  booking_jyotishi uuid;
  session_provider text;
  session_pandit uuid;
  session_jyotishi uuid;
BEGIN
  SELECT provider_type, pandit_profile_id, jyotishi_profile_id
    INTO booking_provider, booking_pandit, booking_jyotishi
    FROM bookings WHERE id=NEW.booking_id;
  SELECT provider_type, pandit_profile_id, jyotishi_profile_id
    INTO session_provider, session_pandit, session_jyotishi
    FROM consultation_coin_sessions WHERE id=NEW.consultation_session_id;

  IF booking_provider IS DISTINCT FROM NEW.provider_type
     OR booking_pandit IS DISTINCT FROM NEW.pandit_profile_id
     OR booking_jyotishi IS DISTINCT FROM NEW.jyotishi_profile_id
     OR session_provider IS DISTINCT FROM NEW.provider_type
     OR session_pandit IS DISTINCT FROM NEW.pandit_profile_id
     OR session_jyotishi IS DISTINCT FROM NEW.jyotishi_profile_id THEN
    RAISE EXCEPTION 'Professional earning provider must match both its booking and consultation session.'
      USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER professional_earning_provider_identity_validate
BEFORE INSERT OR UPDATE OF provider_type, pandit_profile_id, jyotishi_profile_id, booking_id, consultation_session_id
ON professional_earning_entries
FOR EACH ROW EXECUTE FUNCTION validate_professional_earning_identity();


CREATE TABLE professional_settlement_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_number text NOT NULL UNIQUE,
  provider_type text NOT NULL CHECK (provider_type IN ('pandit','jyotishi')),
  pandit_profile_id uuid REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  jyotishi_profile_id uuid REFERENCES jyotishi_profiles(id) ON DELETE RESTRICT,
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency='INR'),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','pending_review','approved','paid','rejected','reversed')),
  prepared_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  approved_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  paid_recorded_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  payment_reference text,
  payment_recorded_at timestamptz,
  review_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT professional_settlement_provider_identity_check CHECK (
    (provider_type='pandit' AND pandit_profile_id IS NOT NULL AND jyotishi_profile_id IS NULL)
    OR
    (provider_type='jyotishi' AND pandit_profile_id IS NULL AND jyotishi_profile_id IS NOT NULL)
  ),
  CONSTRAINT professional_settlement_separation_check CHECK (
    (approved_by IS NULL OR approved_by <> prepared_by)
    AND (paid_recorded_by IS NULL OR paid_recorded_by <> prepared_by)
    AND (approved_by IS NULL OR paid_recorded_by IS NULL OR approved_by <> paid_recorded_by)
  ),
  CONSTRAINT professional_settlement_paid_fields_check CHECK (
    status <> 'paid'
    OR (
      approved_by IS NOT NULL AND paid_recorded_by IS NOT NULL
      AND payment_reference IS NOT NULL AND length(btrim(payment_reference)) > 0
      AND payment_recorded_at IS NOT NULL
    )
  )
);
CREATE INDEX professional_settlement_provider_status_idx
  ON professional_settlement_batches(provider_type, status, created_at DESC);
CREATE INDEX professional_settlement_pandit_idx
  ON professional_settlement_batches(pandit_profile_id, created_at DESC)
  WHERE provider_type='pandit';
CREATE INDEX professional_settlement_jyotishi_idx
  ON professional_settlement_batches(jyotishi_profile_id, created_at DESC)
  WHERE provider_type='jyotishi';

CREATE TABLE professional_settlement_lines (
  settlement_batch_id uuid NOT NULL REFERENCES professional_settlement_batches(id) ON DELETE RESTRICT,
  earning_entry_id uuid NOT NULL REFERENCES professional_earning_entries(id) ON DELETE RESTRICT,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  PRIMARY KEY(settlement_batch_id, earning_entry_id)
);
CREATE UNIQUE INDEX professional_settlement_line_active_earning_idx
  ON professional_settlement_lines(earning_entry_id) WHERE released_at IS NULL;

-- Prevent a settlement from mixing providers or profiles and prevent amounts
-- from exceeding the earning amount. Application transactions still lock rows
-- and perform final eligibility/state validation before review or payment.
CREATE OR REPLACE FUNCTION validate_professional_settlement_line()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  batch professional_settlement_batches%ROWTYPE;
  earning professional_earning_entries%ROWTYPE;
BEGIN
  SELECT * INTO batch FROM professional_settlement_batches
   WHERE id=NEW.settlement_batch_id FOR UPDATE;
  SELECT * INTO earning FROM professional_earning_entries
   WHERE id=NEW.earning_entry_id FOR UPDATE;

  IF batch.id IS NULL OR earning.id IS NULL THEN
    RAISE EXCEPTION 'Professional settlement batch and earning entry must exist.'
      USING ERRCODE='23503';
  END IF;
  IF batch.status='paid' THEN
    RAISE EXCEPTION 'Cannot add or change lines on a paid professional settlement.'
      USING ERRCODE='55000';
  END IF;
  IF batch.provider_type IS DISTINCT FROM earning.provider_type
     OR batch.pandit_profile_id IS DISTINCT FROM earning.pandit_profile_id
     OR batch.jyotishi_profile_id IS DISTINCT FROM earning.jyotishi_profile_id THEN
    RAISE EXCEPTION 'Professional settlement cannot mix providers or professional profiles.'
      USING ERRCODE='23514';
  END IF;
  IF earning.professional_amount_paise IS NULL
     OR NEW.amount_paise <> earning.professional_amount_paise THEN
    RAISE EXCEPTION 'Settlement line must equal the full valued professional earning.'
      USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER professional_settlement_line_validate
BEFORE INSERT OR UPDATE OF settlement_batch_id, earning_entry_id, amount_paise
ON professional_settlement_lines
FOR EACH ROW EXECUTE FUNCTION validate_professional_settlement_line();

CREATE OR REPLACE FUNCTION prevent_paid_professional_settlement_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status='paid' THEN
    RAISE EXCEPTION 'Paid professional settlement batches are immutable; use a compensating reversal.'
      USING ERRCODE='55000';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER professional_settlement_batch_immutable_after_paid
BEFORE UPDATE OR DELETE ON professional_settlement_batches
FOR EACH ROW EXECUTE FUNCTION prevent_paid_professional_settlement_mutation();

CREATE OR REPLACE FUNCTION prevent_paid_professional_settlement_line_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  target_status text;
BEGIN
  SELECT status INTO target_status FROM professional_settlement_batches
   WHERE id=OLD.settlement_batch_id FOR UPDATE;
  IF target_status='paid' THEN
    RAISE EXCEPTION 'Lines belonging to a paid professional settlement are immutable.'
      USING ERRCODE='55000';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  IF NEW.settlement_batch_id IS DISTINCT FROM OLD.settlement_batch_id THEN
    SELECT status INTO target_status FROM professional_settlement_batches
     WHERE id=NEW.settlement_batch_id;
    IF target_status='paid' THEN
      RAISE EXCEPTION 'Cannot move a line into a paid professional settlement.'
        USING ERRCODE='55000';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER professional_settlement_line_immutable_after_paid
BEFORE UPDATE OR DELETE ON professional_settlement_lines
FOR EACH ROW EXECUTE FUNCTION prevent_paid_professional_settlement_line_mutation();

CREATE OR REPLACE FUNCTION prevent_settled_professional_earning_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    RAISE EXCEPTION 'Professional earning ledger entries cannot be deleted; use a compensating entry.'
      USING ERRCODE='55000';
  END IF;
  IF OLD.status IN ('settled','reversed') THEN
    RAISE EXCEPTION 'Settled or reversed professional earning entries are immutable.'
      USING ERRCODE='55000';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER professional_earning_no_delete_or_mutate_after_settlement
BEFORE UPDATE OR DELETE ON professional_earning_entries
FOR EACH ROW EXECUTE FUNCTION prevent_settled_professional_earning_mutation();

COMMENT ON TABLE professional_earning_entries IS
  'Provider-neutral professional earning ledger. Values remain NULL and status policy_pending until approved commercial policy and verified billing exist.';
COMMENT ON TABLE professional_settlement_batches IS
  'Provider-neutral settlement workflow foundation. No payout provider integration or automatic payout is enabled.';
COMMENT ON TABLE professional_settlement_lines IS
  'Immutable-after-payment allocation of valued professional earnings to a settlement batch.';
