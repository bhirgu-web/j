-- Enforce all three-person settlement actor boundaries for future writes
-- without blocking deployment on legacy rows. Run the read-only checker audit,
-- remediate any historical violations, then validate these constraints.
ALTER TABLE pandit_settlement_batches
  ADD CONSTRAINT pandit_settlement_preparer_differs_from_approver
  CHECK (
    prepared_by IS NULL
    OR approved_by IS NULL
    OR prepared_by <> approved_by
  ) NOT VALID,
  ADD CONSTRAINT pandit_settlement_preparer_differs_from_payer
  CHECK (
    prepared_by IS NULL
    OR paid_recorded_by IS NULL
    OR prepared_by <> paid_recorded_by
  ) NOT VALID,
  ADD CONSTRAINT pandit_settlement_approver_differs_from_payer
  CHECK (
    approved_by IS NULL
    OR paid_recorded_by IS NULL
    OR approved_by <> paid_recorded_by
  ) NOT VALID;

-- NOT VALID skips scanning existing rows but still enforces each CHECK for
-- newly inserted or updated rows. Validation must wait until the audit is clear.
