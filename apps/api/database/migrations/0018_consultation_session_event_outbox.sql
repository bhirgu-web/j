-- Durable consultation warning/stop events. Delivery adapters consume this outbox separately.
CREATE TABLE consultation_session_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES consultation_coin_sessions(id) ON DELETE RESTRICT,
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  event_type text NOT NULL CHECK (event_type IN ('balance_warning','balance_exhausted','billing_error')),
  event_key text NOT NULL UNIQUE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  delivery_status text NOT NULL DEFAULT 'pending'
    CHECK (delivery_status IN ('pending','processing','delivered','failed')),
  delivery_attempts integer NOT NULL DEFAULT 0 CHECK (delivery_attempts >= 0),
  last_delivery_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz
);
CREATE INDEX consultation_session_events_pending_idx
  ON consultation_session_events(created_at)
  WHERE delivery_status IN ('pending','failed');
CREATE INDEX consultation_session_events_session_idx
  ON consultation_session_events(session_id,created_at);
