-- Require every named birth-place insert path to supply an explicit elevation.
-- The service validator already rejects missing values; remove the database
-- default as a final guard against direct SQL/import paths silently using 0 m.
ALTER TABLE birth_place_references
  ALTER COLUMN elevation_meters DROP DEFAULT;

COMMENT ON COLUMN birth_place_references.elevation_meters IS
  'Source-backed elevation in metres; callers must provide an explicit value. Zero is valid only when sourced, never as an implicit default.';
