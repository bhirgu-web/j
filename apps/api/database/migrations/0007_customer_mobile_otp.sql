-- Customer mobile OTP authentication and customer profile/address foundation.
-- Apply only to the dedicated Karma Phal Jyotish development database.
-- OTP values are stored only as keyed hashes; raw OTPs must never be persisted or logged.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_login_at timestamptz;

CREATE TABLE IF NOT EXISTS customer_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  full_name text,
  preferred_language text NOT NULL DEFAULT 'hi' CHECK (preferred_language IN ('hi','en')),
  date_of_birth date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customer_profiles(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'घर',
  recipient_name text NOT NULL,
  phone_e164 text NOT NULL,
  address_line1 text NOT NULL,
  address_line2 text,
  landmark text,
  state text NOT NULL,
  district text,
  city text NOT NULL,
  pin_code char(6) NOT NULL CHECK (pin_code ~ '^[0-9]{6}$'),
  country_code char(2) NOT NULL DEFAULT 'IN' CHECK (country_code = 'IN'),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_addresses_customer_idx
  ON customer_addresses(customer_id, is_default DESC, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS customer_addresses_one_default_idx
  ON customer_addresses(customer_id) WHERE is_default = true;

CREATE TABLE IF NOT EXISTS customer_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 text NOT NULL,
  otp_hash text NOT NULL,
  purpose text NOT NULL DEFAULT 'login' CHECK (purpose IN ('login')),
  expires_at timestamptz NOT NULL,
  resend_after timestamptz NOT NULL,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  max_attempts smallint NOT NULL DEFAULT 5 CHECK (max_attempts = 5),
  consumed_at timestamptz,
  request_ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_otp_phone_created_idx
  ON customer_otp_challenges(phone_e164, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_otp_expiry_idx
  ON customer_otp_challenges(expires_at) WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS customer_otp_created_at_idx
  ON customer_otp_challenges(created_at);

CREATE TABLE IF NOT EXISTS customer_otp_rate_limits (
  rate_key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_otp_rate_limits_updated_at_idx
  ON customer_otp_rate_limits(updated_at);

COMMENT ON TABLE customer_otp_challenges IS
  'Short-lived, single-use OTP challenges. Store keyed hashes only; never log OTPs.';
COMMENT ON TABLE customer_otp_rate_limits IS
  'Server-side OTP request throttles by hashed phone and client network identity.';
