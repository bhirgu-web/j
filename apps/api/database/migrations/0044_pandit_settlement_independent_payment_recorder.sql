-- Enforce future three-person settlement lifecycle writes without making
-- deployment depend on legacy rows already recorded under the older policy.
-- Existing rows must be audited and remediated before VALIDATE CONSTRAINT.
ALTER TABLE pandit_settlement_batches
  ADD CONSTRAINT pandit_settlement_approver_differs_from_payer
  CHECK (
    paid_recorded_by IS NULL
    OR approved_by IS NULL
    OR paid_recorded_by <> approved_by
  ) NOT VALID;

-- NOT VALID still enforces the CHECK for new and updated rows. It only defers
-- scanning legacy rows; validate after the duplicate-actor report is clear.
