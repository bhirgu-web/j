-- Route consultation event inbox records to the one professional assigned to the booking.
-- The customer remains a recipient; professional delivery is provider-type aware.
CREATE OR REPLACE FUNCTION enqueue_consultation_session_notifications()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  assigned_professional_user_id uuid;
  assigned_provider_type text;
  booking_customer_id uuid;
  booking_pandit_profile_id uuid;
  booking_jyotishi_profile_id uuid;
BEGIN
  SELECT b.customer_id,b.provider_type,b.pandit_profile_id,b.jyotishi_profile_id
    INTO booking_customer_id,assigned_provider_type,booking_pandit_profile_id,booking_jyotishi_profile_id
  FROM bookings b
  WHERE b.id=NEW.booking_id;

  IF booking_customer_id IS NULL OR booking_customer_id<>NEW.customer_id THEN
    RAISE EXCEPTION 'Consultation notification event customer does not match its booking';
  END IF;

  IF assigned_provider_type='pandit' THEN
    IF booking_pandit_profile_id IS NULL OR booking_jyotishi_profile_id IS NOT NULL THEN
      RAISE EXCEPTION 'Invalid Pandit provider identity for consultation notification';
    END IF;
    SELECT p.user_id INTO assigned_professional_user_id
    FROM pandit_profiles p WHERE p.id=booking_pandit_profile_id;
  ELSIF assigned_provider_type='jyotishi' THEN
    IF booking_jyotishi_profile_id IS NULL OR booking_pandit_profile_id IS NOT NULL THEN
      RAISE EXCEPTION 'Invalid Jyotishi provider identity for consultation notification';
    END IF;
    SELECT j.user_id INTO assigned_professional_user_id
    FROM jyotishi_profiles j WHERE j.id=booking_jyotishi_profile_id;
  ELSIF assigned_provider_type IS NOT NULL THEN
    RAISE EXCEPTION 'Unsupported provider type for consultation notification';
  END IF;

  IF assigned_provider_type IS NOT NULL AND assigned_professional_user_id IS NULL THEN
    RAISE EXCEPTION 'Assigned consultation professional account was not found';
  END IF;

  INSERT INTO consultation_session_notifications(event_id,recipient_user_id)
  VALUES (NEW.id,NEW.customer_id)
  ON CONFLICT(event_id,recipient_user_id) DO NOTHING;

  IF assigned_professional_user_id IS NOT NULL AND assigned_professional_user_id<>NEW.customer_id THEN
    INSERT INTO consultation_session_notifications(event_id,recipient_user_id)
    VALUES (NEW.id,assigned_professional_user_id)
    ON CONFLICT(event_id,recipient_user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
