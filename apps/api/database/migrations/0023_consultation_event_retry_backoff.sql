ALTER TABLE consultation_session_events
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz;

CREATE INDEX IF NOT EXISTS consultation_session_events_retry_idx
  ON consultation_session_events(next_attempt_at)
  WHERE delivery_status='failed';
