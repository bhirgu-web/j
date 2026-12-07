-- Canonical, disambiguated place references for birth details.
-- This catalog stores geographic reference data only; personal birth details
-- remain encrypted inside kundli_records.encrypted_birth_data.

CREATE TABLE IF NOT EXISTS birth_place_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  locality_name text NOT NULL CHECK (length(btrim(locality_name)) BETWEEN 2 AND 120),
  locality_type text NOT NULL CHECK (locality_type IN ('village','town','city','other')),
  subdistrict_name text NOT NULL CHECK (length(btrim(subdistrict_name)) BETWEEN 2 AND 120),
  district_name text NOT NULL CHECK (length(btrim(district_name)) BETWEEN 2 AND 120),
  state_province_name text NOT NULL CHECK (length(btrim(state_province_name)) BETWEEN 2 AND 120),
  country_name text NOT NULL CHECK (length(btrim(country_name)) BETWEEN 2 AND 120),
  country_code char(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  administrative_hierarchy jsonb NOT NULL CHECK (
    jsonb_typeof(administrative_hierarchy) = 'array'
    AND jsonb_array_length(administrative_hierarchy) BETWEEN 3 AND 12
  ),
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  elevation_meters double precision NOT NULL DEFAULT 0 CHECK (elevation_meters BETWEEN -500 AND 9000),
  time_zone text NOT NULL CHECK (length(btrim(time_zone)) BETWEEN 2 AND 80),
  source_provider text NOT NULL CHECK (source_provider IN ('google_maps','openstreetmap','government_registry','manual_verified')),
  source_place_id text NOT NULL CHECK (length(btrim(source_place_id)) BETWEEN 2 AND 300),
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending','verified','rejected','needs_review')),
  verified_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_provider, source_place_id)
);

CREATE INDEX IF NOT EXISTS birth_place_references_name_hierarchy_idx
  ON birth_place_references (lower(locality_name), lower(subdistrict_name), lower(district_name), lower(state_province_name), country_code);
CREATE INDEX IF NOT EXISTS birth_place_references_verified_idx
  ON birth_place_references (verification_status, country_code, lower(district_name));
CREATE INDEX IF NOT EXISTS birth_place_references_coordinates_idx
  ON birth_place_references (latitude, longitude);

COMMENT ON TABLE birth_place_references IS
  'Canonical geographic references. Search results must display locality, subdistrict/tehsil, district, state/province and country together. Only verified references may be offered as verified birth locations.';
