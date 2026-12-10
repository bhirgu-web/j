-- Persist the 100ms runtime session identity separately from our application session.
-- The provider room may outlive an individual 100ms session; webhook events must bind
-- to the exact runtime session before mutating participant or consultation state.
ALTER TABLE consultation_coin_sessions
  ADD COLUMN provider_session_id text;

CREATE UNIQUE INDEX consultation_coin_sessions_provider_session_uidx
  ON consultation_coin_sessions(provider, provider_session_id)
  WHERE provider_session_id IS NOT NULL;
