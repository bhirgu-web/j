-- Reschedule requests preserve the accepted booking until the assigned Pandit approves.
CREATE TABLE consultation_reschedule_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
 requested_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 requested_by_role text NOT NULL CHECK(requested_by_role IN ('customer','pandit')),
 previous_scheduled_at timestamptz,
 proposed_scheduled_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','cancelled')),
 responded_by_user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
 response_reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 responded_at timestamptz
);
CREATE UNIQUE INDEX consultation_reschedule_one_pending_per_booking
 ON consultation_reschedule_requests(booking_id) WHERE status='pending';
ALTER TABLE consultation_booking_notifications
 DROP CONSTRAINT consultation_booking_notifications_event_type_check;
ALTER TABLE consultation_booking_notifications
 ADD CONSTRAINT consultation_booking_notifications_event_type_check
 CHECK(event_type IN ('booking_requested','booking_accepted','booking_declined','booking_cancelled','booking_cancelled_by_pandit','reschedule_requested','reschedule_accepted','reschedule_declined'));

-- Reschedule notifications may repeat for the same booking; make each request idempotent
-- by requestId while preserving de-duplication for legacy events without requestId.
ALTER TABLE consultation_booking_notifications
 DROP CONSTRAINT IF EXISTS consultation_booking_notifications_booking_id_recipient_user_id_event_type_key;
CREATE UNIQUE INDEX consultation_booking_notifications_event_dedupe_idx
 ON consultation_booking_notifications(booking_id,recipient_user_id,event_type,COALESCE(payload->>'requestId',''));
