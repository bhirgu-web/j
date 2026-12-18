-- Permit GeoNames as an explicit provenance source for pending birth-place candidates.
-- This does not insert or verify any location records.
ALTER TABLE birth_place_references
  DROP CONSTRAINT IF EXISTS birth_place_references_source_provider_check;

ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_references_source_provider_check
  CHECK (source_provider IN ('google_maps','openstreetmap','government_registry','manual_verified','geonames'))
  NOT VALID;
