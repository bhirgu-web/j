-- Explicit participant-initiated session interruption and transport stop outbox.
-- No wallet credit is generated: elapsed per-minute debits remain immutable.
ALTER TABLE consultation_session_events
 DROP CONSTRAINT consultation_session_events_event_type_check;
ALTER TABLE consultation_session_events
 ADD CONSTRAINT consultation_session_events_event_type_check
 CHECK(event_type IN ('balance_warning','balance_exhausted','billing_error','session_interrupted'));
ALTER TABLE consultation_booking_notifications
 DROP CONSTRAINT consultation_booking_notifications_event_type_check;
ALTER TABLE consultation_booking_notifications
 ADD CONSTRAINT consultation_booking_notifications_event_type_check
 CHECK(event_type IN ('booking_requested','booking_accepted','booking_declined','booking_cancelled','booking_cancelled_by_pandit','reschedule_requested','reschedule_accepted','reschedule_declined','consultation_interrupted'));
