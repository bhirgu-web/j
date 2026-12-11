-- Preserve substring search semantics while avoiding full scans of the verified
-- birth-place catalog for ordinary (3+ character) locality queries.
-- pg_trgm is available on supported PostgreSQL/Neon deployments.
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
