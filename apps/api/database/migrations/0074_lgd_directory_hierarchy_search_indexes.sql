-- Trigram indexes support the case-insensitive substring predicates used by the shared LGD directory search.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS birth_place_directory_subdistrict_trgm_idx
  ON birth_place_directory USING gin (lower(subdistrict_name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS birth_place_directory_district_trgm_idx
  ON birth_place_directory USING gin (lower(district_name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS birth_place_directory_state_trgm_idx
  ON birth_place_directory USING gin (lower(state_name) gin_trgm_ops);
