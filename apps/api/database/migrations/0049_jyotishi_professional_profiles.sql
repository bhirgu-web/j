-- Jyotishi professional profile and service foundation.
-- This migration deliberately does not route bookings or finance through Pandit tables.
-- A separate provider-aware booking/session/ledger migration must land before Jyotishi
-- consultations can be sold, assigned, notified, or settled.

CREATE TABLE IF NOT EXISTS jyotishi_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  public_name text NOT NULL CHECK (length(btrim(public_name)) BETWEEN 2 AND 120),
  legal_name text NOT NULL CHECK (length(btrim(legal_name)) BETWEEN 2 AND 120),
  phone_e164 text NOT NULL,
  email text,
  bio text,
  experience_years integer NOT NULL DEFAULT 0 CHECK (experience_years BETWEEN 0 AND 80),
  qualifications jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(qualifications) = 'array'),
  astrology_systems text[] NOT NULL DEFAULT '{}',
  languages text[] NOT NULL DEFAULT ARRAY['hi']::text[],
  address jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(address) = 'object'),
  verification_status text NOT NULL DEFAULT 'applied'
    CHECK (verification_status IN ('applied','under_review','verified','active','suspended','rejected')),
  application_submitted_at timestamptz,
  rejection_reason text,
  verified_at timestamptz,
  verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS jyotishi_profiles_phone_unique
  ON jyotishi_profiles(phone_e164);
CREATE INDEX IF NOT EXISTS jyotishi_profiles_status_created_idx
  ON jyotishi_profiles(verification_status, created_at DESC);

CREATE TABLE IF NOT EXISTS jyotishi_services (
  jyotishi_profile_id uuid NOT NULL REFERENCES jyotishi_profiles(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  price_paise bigint CHECK (price_paise IS NULL OR price_paise >= 0),
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (jyotishi_profile_id, service_id)
);
CREATE INDEX IF NOT EXISTS jyotishi_services_service_active_idx
  ON jyotishi_services(service_id, is_active);

CREATE TABLE IF NOT EXISTS jyotishi_availability_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jyotishi_profile_id uuid NOT NULL REFERENCES jyotishi_profiles(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS jyotishi_availability_profile_idx
  ON jyotishi_availability_rules(jyotishi_profile_id, weekday)
  WHERE is_active = true;

INSERT INTO roles(code,label) VALUES ('jyotishi','Jyotishi') ON CONFLICT (code) DO NOTHING;

INSERT INTO permissions(code,label,description) VALUES
 ('jyotishis:manage','Manage Jyotishi profiles','Review and manage Jyotishi professional profiles.'),
 ('jyotishi_services:manage','Manage Jyotishi services','Configure professional Jyotishi service offerings.')
ON CONFLICT (code) DO NOTHING;

-- Super Admin receives the complete permission set, including this new migration.
INSERT INTO role_permissions(role_id,permission_code)
SELECT r.id,p.code
FROM roles r
CROSS JOIN (VALUES ('jyotishis:manage'),('jyotishi_services:manage')) AS p(code)
WHERE r.code='super_admin'
ON CONFLICT DO NOTHING;

-- Ordinary Admin gets profile and service administration; operational finance remains
-- separately permissioned and is not granted by this migration.
INSERT INTO role_permissions(role_id,permission_code)
SELECT r.id,p.code
FROM roles r
CROSS JOIN (VALUES ('jyotishis:manage'),('jyotishi_services:manage')) AS p(code)
WHERE r.code='admin'
ON CONFLICT DO NOTHING;
