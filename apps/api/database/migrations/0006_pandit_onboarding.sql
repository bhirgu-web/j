-- Pandit onboarding and verification foundation.
-- Private document bytes must live in private object storage; this table stores metadata only.
ALTER TABLE pandit_profiles
  ADD COLUMN IF NOT EXISTS legal_name text,
  ADD COLUMN IF NOT EXISTS phone_e164 text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS address jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS qualifications jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS sampradaya text,
  ADD COLUMN IF NOT EXISTS languages text[] NOT NULL DEFAULT ARRAY['hi']::text[],
  ADD COLUMN IF NOT EXISTS application_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS rejection_reason text;

CREATE UNIQUE INDEX IF NOT EXISTS pandit_profiles_phone_e164_unique
  ON pandit_profiles(phone_e164) WHERE phone_e164 IS NOT NULL;
CREATE INDEX IF NOT EXISTS pandit_profiles_verification_status_idx
  ON pandit_profiles(verification_status, created_at);

CREATE TABLE IF NOT EXISTS pandit_verification_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pandit_profile_id uuid NOT NULL REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  document_type text NOT NULL CHECK (document_type IN ('identity','address','qualification','experience','other')),
  storage_key text NOT NULL UNIQUE,
  original_filename text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  review_status text NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending','approved','rejected')),
  scan_status text NOT NULL DEFAULT 'pending'
    CHECK (scan_status IN ('pending','clean','infected')),
  scan_completed_at timestamptz,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pandit_documents_profile_idx
  ON pandit_verification_documents(pandit_profile_id, uploaded_at DESC);

CREATE TABLE IF NOT EXISTS pandit_verification_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pandit_profile_id uuid NOT NULL REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  from_status text,
  to_status text NOT NULL CHECK (to_status IN ('applied','under_review','verified','active','suspended','rejected')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pandit_verification_events_profile_idx
  ON pandit_verification_events(pandit_profile_id, created_at DESC);

CREATE TABLE IF NOT EXISTS pandit_availability_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pandit_profile_id uuid NOT NULL REFERENCES pandit_profiles(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS pandit_availability_profile_idx
  ON pandit_availability_rules(pandit_profile_id, weekday) WHERE is_active = true;
