CREATE TABLE consultation_booking_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  event_type text NOT NULL CHECK (event_type IN ('booking_requested','booking_accepted','booking_declined')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(booking_id,recipient_user_id,event_type)
);
CREATE INDEX consultation_booking_notifications_inbox_idx
  ON consultation_booking_notifications(recipient_user_id,created_at DESC)
  WHERE read_at IS NULL;
