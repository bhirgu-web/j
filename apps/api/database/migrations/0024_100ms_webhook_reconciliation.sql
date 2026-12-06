-- Idempotent 100ms webhook inbox and per-participant presence.
-- The normal 100ms workspace webhook security mechanism is a configured secret header;
-- do not assume x-100ms-signature exists outside HIPAA workspaces.
CREATE TABLE consultation_100ms_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  provider_room_id text,
  provider_session_id text,
  provider_peer_id text,
  provider_user_id text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX consultation_100ms_webhook_room_idx
  ON consultation_100ms_webhook_events(provider_room_id, received_at DESC);

CREATE TABLE consultation_100ms_participants (
  session_id uuid NOT NULL REFERENCES consultation_coin_sessions(id) ON DELETE RESTRICT,
  provider_peer_id text NOT NULL,
  provider_user_id uuid,
  presence_status text NOT NULL CHECK (presence_status IN ('joined','left')),
  joined_at timestamptz,
  left_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(session_id, provider_peer_id)
);
CREATE INDEX consultation_100ms_participants_active_idx
  ON consultation_100ms_participants(session_id, presence_status);
