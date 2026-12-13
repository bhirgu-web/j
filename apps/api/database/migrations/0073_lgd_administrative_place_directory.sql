-- Administrative place names/codes are searchable separately from verified astronomical locations.
-- LGD does not provide coordinates, elevation or IANA timezone in the supplied extract.
CREATE TABLE IF NOT EXISTS birth_place_directory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_provider text NOT NULL CHECK (source_provider = 'lgd'),
  state_code text NOT NULL CHECK (length(btrim(state_code)) BETWEEN 1 AND 20),
  state_name text NOT NULL CHECK (length(btrim(state_name)) BETWEEN 2 AND 120),
  district_code text NOT NULL CHECK (length(btrim(district_code)) BETWEEN 1 AND 20),
  district_name text NOT NULL CHECK (length(btrim(district_name)) BETWEEN 2 AND 120),
  subdistrict_code text NOT NULL CHECK (length(btrim(subdistrict_code)) BETWEEN 1 AND 20),
  subdistrict_name text NOT NULL CHECK (length(btrim(subdistrict_name)) BETWEEN 2 AND 120),
  village_code text NOT NULL CHECK (length(btrim(village_code)) BETWEEN 1 AND 30),
  village_name text NOT NULL CHECK (length(btrim(village_name)) BETWEEN 2 AND 160),
  village_name_local text CHECK (village_name_local IS NULL OR length(village_name_local) <= 160),
  village_status text NOT NULL CHECK (village_status IN ('Inhabitant','Un-Inhabitant','Forest')),
  village_version text,
  dataset_version text NOT NULL CHECK (length(btrim(dataset_version)) BETWEEN 2 AND 80),
  dataset_license text,
  source_reference text NOT NULL CHECK (length(btrim(source_reference)) BETWEEN 8 AND 500),
  calculation_ready boolean NOT NULL DEFAULT false CHECK (calculation_ready = false),
  imported_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_provider, state_code, village_code)
);
CREATE INDEX IF NOT EXISTS birth_place_directory_village_name_trgm_idx
  ON birth_place_directory USING gin (lower(village_name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS birth_place_directory_local_name_trgm_idx
  ON birth_place_directory USING gin (lower(village_name_local) gin_trgm_ops)
  WHERE village_name_local IS NOT NULL;
CREATE INDEX IF NOT EXISTS birth_place_directory_hierarchy_idx
  ON birth_place_directory (state_code, district_code, subdistrict_code, village_code);
CREATE INDEX IF NOT EXISTS birth_place_directory_status_idx
  ON birth_place_directory (state_code, village_status, district_code);
COMMENT ON TABLE birth_place_directory IS
  'Administrative name/code directory imported from official LGD extracts. These rows are not astronomical birth locations: no coordinates, elevation or timezone are implied; calculation_ready is permanently false.';
