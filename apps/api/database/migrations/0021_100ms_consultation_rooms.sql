ALTER TABLE consultation_coin_sessions
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS provider_room_id text,
  ADD COLUMN IF NOT EXISTS provider_room_name text,
  ADD COLUMN IF NOT EXISTS provider_room_created_at timestamptz;

ALTER TABLE consultation_coin_sessions
  ADD CONSTRAINT consultation_coin_sessions_provider_check
  CHECK (provider IS NULL OR provider IN ('100ms'));

CREATE UNIQUE INDEX IF NOT EXISTS consultation_coin_sessions_provider_room_uidx
  ON consultation_coin_sessions(provider, provider_room_id)
  WHERE provider_room_id IS NOT NULL;
