-- Phase 1 Pandit finance ledger and manual settlement controls.
-- INR earning values remain nullable until the owner approves coin valuation,
-- Pandit share, commission and tax policy. No payout integration is created.

CREATE TABLE pandit_earning_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pandit_profile_id uuid NOT NULL REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  consultation_session_id uuid NOT NULL UNIQUE REFERENCES consultation_coin_sessions(id) ON DELETE RESTRICT,
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  gross_amount_paise bigint CHECK (gross_amount_paise IS NULL OR gross_amount_paise >= 0),
  pandit_amount_paise bigint CHECK (pandit_amount_paise IS NULL OR pandit_amount_paise >= 0),
  policy_version text,
  status text NOT NULL DEFAULT 'policy_pending'
    CHECK (status IN ('policy_pending','eligible','held','settled','reversed')),
  hold_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    status <> 'eligible'
    OR (pandit_amount_paise IS NOT NULL AND policy_version IS NOT NULL)
  )
);
CREATE INDEX pandit_earning_profile_status_idx
  ON pandit_earning_entries(pandit_profile_id, status, created_at DESC);
CREATE INDEX pandit_earning_booking_idx
  ON pandit_earning_entries(booking_id);

CREATE TABLE pandit_settlement_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_number text NOT NULL UNIQUE,
  pandit_profile_id uuid NOT NULL REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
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
  CHECK (approved_by IS NULL OR approved_by <> prepared_by),
  CHECK (paid_recorded_by IS NULL OR paid_recorded_by <> prepared_by),
  CHECK (
    status <> 'paid'
    OR (approved_by IS NOT NULL AND paid_recorded_by IS NOT NULL
        AND payment_reference IS NOT NULL AND payment_recorded_at IS NOT NULL)
  )
);
CREATE INDEX pandit_settlement_profile_idx
  ON pandit_settlement_batches(pandit_profile_id, created_at DESC);
CREATE INDEX pandit_settlement_status_idx
  ON pandit_settlement_batches(status, created_at);

CREATE TABLE pandit_settlement_lines (
  settlement_batch_id uuid NOT NULL REFERENCES pandit_settlement_batches(id) ON DELETE RESTRICT,
  earning_entry_id uuid NOT NULL REFERENCES pandit_earning_entries(id) ON DELETE RESTRICT,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  PRIMARY KEY(settlement_batch_id, earning_entry_id)
);
CREATE UNIQUE INDEX pandit_settlement_line_active_earning_idx
  ON pandit_settlement_lines(earning_entry_id) WHERE released_at IS NULL;

-- Every ended consultation gets a policy-pending earning source row.
-- Monetary values intentionally remain NULL until an approved finance policy exists.
CREATE OR REPLACE FUNCTION create_pandit_earning_source_for_ended_session()
RETURNS trigger
LANGUAGE plpgsql
AS 'BEGIN
  IF OLD.status = ''active'' AND NEW.status = ''ended'' THEN
    INSERT INTO pandit_earning_entries(pandit_profile_id, booking_id, consultation_session_id, status)
    SELECT b.pandit_profile_id, b.id, NEW.id, ''policy_pending''
      FROM bookings b
     WHERE b.id = NEW.booking_id AND b.pandit_profile_id IS NOT NULL
    ON CONFLICT (consultation_session_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;';

CREATE TRIGGER consultation_session_create_pandit_earning
AFTER UPDATE OF status ON consultation_coin_sessions
FOR EACH ROW EXECUTE FUNCTION create_pandit_earning_source_for_ended_session();

INSERT INTO permissions(code,label,description) VALUES
 ('finance:read','View finance records','View Pandit earnings and settlement records.'),
 ('finance:prepare','Prepare settlements','Create and submit draft Pandit settlement batches.'),
 ('finance:approve','Approve settlements','Approve or reject settlement batches prepared by another administrator.'),
 ('finance:record_payment','Record settlement payment','Record an externally completed settlement payment with its reference.')
ON CONFLICT(code) DO NOTHING;

INSERT INTO role_permissions(role_id,permission_code)
SELECT r.id,p.code
FROM roles r
CROSS JOIN (VALUES ('finance:read'),('finance:prepare'),('finance:approve'),('finance:record_payment')) AS p(code)
WHERE r.code IN ('super_admin','admin','finance')
ON CONFLICT DO NOTHING;
