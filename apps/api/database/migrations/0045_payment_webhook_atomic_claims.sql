ALTER TABLE payment_webhook_events
  DROP CONSTRAINT IF EXISTS payment_webhook_events_processing_status_check;

ALTER TABLE payment_webhook_events
  ADD CONSTRAINT payment_webhook_events_processing_status_check
  CHECK (processing_status IN ('received','processing','processed','failed','ignored'));

ALTER TABLE payment_webhook_events
  ADD COLUMN IF NOT EXISTS processing_started_at timestamptz;

CREATE INDEX IF NOT EXISTS payment_webhook_events_processing_lease_idx
  ON payment_webhook_events(processing_started_at)
  WHERE processing_status='processing';
