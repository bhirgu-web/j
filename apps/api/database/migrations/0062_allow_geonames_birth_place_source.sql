-- Allow GeoNames as a traceable source for imported birth-place candidates.
-- Imported rows remain pending; only the existing independent review workflow can publish them.
ALTER TABLE birth_place_references
  DROP CONSTRAINT IF EXISTS birth_place_references_source_provider_check;

ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_references_source_provider_check
  CHECK (source_provider IN ('google_maps', 'openstreetmap', 'government_registry', 'geonames', 'manual_verified'))
  NOT VALID;
