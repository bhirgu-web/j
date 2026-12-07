-- Do not cut over while a legacy coin-priced consultation is active.
-- Operators must let it finish or reconcile it before applying this migration.
DO $kpfj$
BEGIN
  IF EXISTS (
    SELECT 1 FROM consultation_coin_sessions
    WHERE status='active' AND inr_rate_snapshot IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot enable INR session compatibility while legacy coin sessions are active; drain/reconcile them first.';
  END IF;
END;
$kpfj$;

-- The legacy session table is retained as a compatibility container for existing
-- 100ms room, participant, chat and event integrations. New INR sessions use the
-- dedicated INR snapshot; no coin pricing snapshot is fabricated.
ALTER TABLE consultation_coin_sessions
  ALTER COLUMN rate_snapshot DROP NOT NULL;

COMMENT ON TABLE consultation_coin_sessions IS
  'Legacy-compatible consultation session lifecycle table. New INR sessions use inr_rate_snapshot; historical coin rate_snapshot values remain unchanged.';
COMMENT ON COLUMN consultation_coin_sessions.inr_rate_snapshot IS
  'Immutable INR pricing snapshot for new INR consultation sessions. NULL for legacy coin sessions.';
