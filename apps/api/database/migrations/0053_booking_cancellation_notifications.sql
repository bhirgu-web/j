-- Permit cancellation notifications for customer-cancelled pending requests.
ALTER TABLE consultation_booking_notifications
  DROP CONSTRAINT consultation_booking_notifications_event_type_check;
ALTER TABLE consultation_booking_notifications
  ADD CONSTRAINT consultation_booking_notifications_event_type_check
  CHECK (event_type IN ('booking_requested','booking_accepted','booking_declined','booking_cancelled','booking_cancelled_by_pandit'));
