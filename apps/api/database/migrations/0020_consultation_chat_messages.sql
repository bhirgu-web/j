CREATE TABLE consultation_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES consultation_coin_sessions(id) ON DELETE RESTRICT,
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  sender_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  sender_role text NOT NULL CHECK (sender_role IN ('customer','pandit')),
  message_text text NOT NULL CHECK (length(message_text) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consultation_chat_messages_session_created_idx
  ON consultation_chat_messages(session_id,created_at,id);
CREATE INDEX consultation_chat_messages_sender_created_idx
  ON consultation_chat_messages(sender_user_id,created_at DESC);
