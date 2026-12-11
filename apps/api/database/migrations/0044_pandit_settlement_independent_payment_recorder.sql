-- Enforce a three-person settlement lifecycle at the database boundary:
-- preparer != approver (existing constraint) and approver != payment recorder.
-- The application also checks this before recording external payment.
ALTER TABLE pandit_settlement_batches
  ADD CONSTRAINT pandit_settlement_approver_differs_from_payer
  CHECK (
    paid_recorded_by IS NULL
    OR approved_by IS NULL
    OR paid_recorded_by <> approved_by
  );
