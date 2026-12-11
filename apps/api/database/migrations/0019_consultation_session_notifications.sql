CREATE TABLE consultation_session_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES consultation_session_events(id) ON DELETE RESTRICT,
  recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_id,recipient_user_id)
);
CREATE INDEX consultation_session_notifications_inbox_idx
  ON consultation_session_notifications(recipient_user_id,created_at DESC)
  WHERE read_at IS NULL;

CREATE OR REPLACE FUNCTION enqueue_consultation_session_notifications()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  assigned_pandit_user_id uuid;
BEGIN
  SELECT p.user_id INTO assigned_pandit_user_id
  FROM bookings b
  JOIN pandit_profiles p ON p.id=b.pandit_profile_id
  WHERE b.id=NEW.booking_id;

  INSERT INTO consultation_session_notifications(event_id,recipient_user_id)
  VALUES (NEW.id,NEW.customer_id)
  ON CONFLICT(event_id,recipient_user_id) DO NOTHING;

  IF assigned_pandit_user_id IS NOT NULL AND assigned_pandit_user_id<>NEW.customer_id THEN
    INSERT INTO consultation_session_notifications(event_id,recipient_user_id)
    VALUES (NEW.id,assigned_pandit_user_id)
    ON CONFLICT(event_id,recipient_user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER consultation_session_event_notifications
AFTER INSERT ON consultation_session_events
FOR EACH ROW EXECUTE FUNCTION enqueue_consultation_session_notifications();
