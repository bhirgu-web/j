-- Karma Phal Jyotish — initial PostgreSQL domain schema.
-- Apply only to a dedicated project database after reviewing the migration.
-- Uses PostgreSQL gen_random_uuid() (available in supported modern PostgreSQL versions).

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  phone_e164 text UNIQUE,
  password_hash text,
  display_name text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'suspended', 'closed')),
  preferred_language text NOT NULL DEFAULT 'hi',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_contact_required CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS pandit_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  public_name text NOT NULL,
  bio text,
  experience_years integer CHECK (experience_years IS NULL OR experience_years >= 0),
  verification_status text NOT NULL DEFAULT 'applied'
    CHECK (verification_status IN ('applied', 'under_review', 'verified', 'active', 'suspended', 'rejected')),
  is_in_house boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES service_categories(id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL,
  delivery_mode text NOT NULL
    CHECK (delivery_mode IN ('online', 'offline', 'both')),
  base_price_paise bigint NOT NULL CHECK (base_price_paise >= 0),
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes > 0),
  requires_pandit boolean NOT NULL DEFAULT true,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS service_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pandit_profile_id uuid NOT NULL REFERENCES pandit_profiles(id) ON DELETE CASCADE,
  country_code char(2) NOT NULL DEFAULT 'IN',
  state_code text,
  district text,
  city text,
  pin_code char(6),
  offers_offline boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT service_areas_pin_format CHECK (pin_code IS NULL OR pin_code ~ '^[0-9]{6}$')
);

CREATE TABLE IF NOT EXISTS pandit_services (
  pandit_profile_id uuid NOT NULL REFERENCES pandit_profiles(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  price_paise bigint CHECK (price_paise IS NULL OR price_paise >= 0),
  is_active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (pandit_profile_id, service_id)
);

CREATE TABLE IF NOT EXISTS bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_number text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  pandit_profile_id uuid REFERENCES pandit_profiles(id) ON DELETE RESTRICT,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'accepted', 'scheduled', 'in_progress', 'completed', 'cancelled', 'refunded', 'disputed')),
  delivery_mode text NOT NULL CHECK (delivery_mode IN ('online', 'offline')),
  scheduled_at timestamptz,
  customer_timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  service_address jsonb,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  customer_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bookings_customer_created_idx ON bookings(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bookings_pandit_schedule_idx ON bookings(pandit_profile_id, scheduled_at);
CREATE INDEX IF NOT EXISTS bookings_status_idx ON bookings(status);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  provider text NOT NULL,
  provider_order_id text UNIQUE,
  provider_payment_id text UNIQUE,
  status text NOT NULL
    CHECK (status IN ('created', 'pending', 'authorized', 'captured', 'failed', 'partially_refunded', 'refunded')),
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  refunded_paise bigint NOT NULL DEFAULT 0 CHECK (refunded_paise >= 0 AND refunded_paise <= amount_paise),
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  captured_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS financial_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid REFERENCES bookings(id) ON DELETE RESTRICT,
  payment_transaction_id uuid REFERENCES payment_transactions(id) ON DELETE RESTRICT,
  entry_type text NOT NULL
    CHECK (entry_type IN ('customer_payment', 'platform_commission', 'pandit_payable', 'gateway_fee', 'tax', 'refund', 'payout', 'adjustment')),
  account_code text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  idempotency_key text NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  request_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs(actor_user_id, created_at DESC);

-- Seed the role vocabulary. Actual user role assignment remains an admin-controlled operation.
INSERT INTO roles (code, label) VALUES
  ('customer', 'Customer'),
  ('pandit', 'Pandit'),
  ('support', 'Support'),
  ('finance', 'Finance'),
  ('reviewer', 'Verification Reviewer'),
  ('admin', 'Administrator'),
  ('super_admin', 'Super Administrator')
ON CONFLICT (code) DO NOTHING;
