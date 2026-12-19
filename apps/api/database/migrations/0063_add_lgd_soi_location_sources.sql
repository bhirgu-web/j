-- Register additional source identifiers for traceable Rajasthan location imports.
-- This expands provenance only; it does not verify or publish any location.
ALTER TABLE birth_place_references
  DROP CONSTRAINT IF EXISTS birth_place_references_source_provider_check;

ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_references_source_provider_check
  CHECK (source_provider IN (
    'google_maps',
    'openstreetmap',
    'government_registry',
    'lgd',
    'survey_of_india',
    'geonames',
    'manual_verified'
  ))
  NOT VALID;
