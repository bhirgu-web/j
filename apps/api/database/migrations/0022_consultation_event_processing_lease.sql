ALTER TABLE consultation_session_events
  ADD COLUMN IF NOT EXISTS processing_started_at timestamptz;

CREATE INDEX IF NOT EXISTS consultation_session_events_stale_processing_idx
  ON consultation_session_events(processing_started_at)
  WHERE delivery_status='processing';
