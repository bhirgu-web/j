-- Allow attributed GeoNames candidates and retain source dataset provenance.
-- Imported rows remain pending until independent review.
ALTER TABLE birth_place_references
  DROP CONSTRAINT IF EXISTS birth_place_references_source_provider_check;
ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_references_source_provider_check
  CHECK (source_provider IN ('google_maps','openstreetmap','government_registry','manual_verified','geonames'));
ALTER TABLE birth_place_references
  ADD COLUMN IF NOT EXISTS source_dataset_version text,
  ADD COLUMN IF NOT EXISTS source_dataset_license text;
ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_source_dataset_version_length
  CHECK (source_dataset_version IS NULL OR length(btrim(source_dataset_version)) BETWEEN 2 AND 80);
ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_source_dataset_license_length
  CHECK (source_dataset_license IS NULL OR length(btrim(source_dataset_license)) BETWEEN 2 AND 120);
COMMENT ON COLUMN birth_place_references.source_provider IS
  'Origin of candidate coordinates and place identity. GeoNames imports require CC BY 4.0 attribution; provider identity does not imply geographic verification.';
