-- Accelerate the verified place search, which uses contains/ILIKE matching.
-- These indexes do not expose pending candidates; the service still filters verified rows.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS birth_place_verified_locality_trgm_idx
  ON birth_place_references USING gin (locality_name gin_trgm_ops)
  WHERE verification_status = 'verified';
CREATE INDEX IF NOT EXISTS birth_place_verified_subdistrict_trgm_idx
  ON birth_place_references USING gin (subdistrict_name gin_trgm_ops)
  WHERE verification_status = 'verified';
CREATE INDEX IF NOT EXISTS birth_place_verified_district_trgm_idx
  ON birth_place_references USING gin (district_name gin_trgm_ops)
  WHERE verification_status = 'verified';
CREATE INDEX IF NOT EXISTS birth_place_verified_state_trgm_idx
  ON birth_place_references USING gin (state_province_name gin_trgm_ops)
  WHERE verification_status = 'verified';
CREATE INDEX IF NOT EXISTS birth_place_verified_country_trgm_idx
  ON birth_place_references USING gin (country_name gin_trgm_ops)
  WHERE verification_status = 'verified';

COMMENT ON INDEX birth_place_verified_locality_trgm_idx IS
  'Supports partial city/village name search without making unverified place candidates publicly searchable.';
