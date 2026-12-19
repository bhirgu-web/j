-- Source-native administrative and coordinate evidence staging.
-- Coordinates are nullable by design: an administrative identity is not a settlement point.
CREATE TABLE IF NOT EXISTS birth_place_source_records (
  id BIGSERIAL PRIMARY KEY,
  source_provider TEXT NOT NULL CHECK (source_provider IN ('lgd','survey_of_india','geonames','government_registry','openstreetmap','google_maps')),
  source_dataset TEXT NOT NULL,
  source_version TEXT NOT NULL,
  source_record_id TEXT NOT NULL,
  entity_level TEXT NOT NULL CHECK (entity_level IN ('country','state','district','subdistrict','village','locality','settlement','unknown')),
  parent_source_record_id TEXT,
  name_original TEXT NOT NULL,
  state_code TEXT,
  district_code TEXT,
  subdistrict_code TEXT,
  village_code TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  coordinate_role TEXT CHECK (coordinate_role IN ('settlement_centre','administrative_point','polygon_centroid','representative_point','unknown')),
  coordinate_crs TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending','reviewed','verified','rejected')),
  source_evidence_url TEXT,
  source_file_sha256 TEXT NOT NULL,
  raw_record JSONB NOT NULL DEFAULT '{}'::jsonb,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT birth_place_source_records_coordinates_pair_check
    CHECK ((latitude IS NULL AND longitude IS NULL) OR
      (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);

CREATE UNIQUE INDEX IF NOT EXISTS birth_place_source_records_source_identity_uq
  ON birth_place_source_records (source_provider, source_dataset, source_version, source_record_id);

CREATE INDEX IF NOT EXISTS birth_place_source_records_admin_lookup_idx
  ON birth_place_source_records (source_provider, entity_level, state_code, district_code, subdistrict_code, village_code);

CREATE INDEX IF NOT EXISTS birth_place_source_records_review_idx
  ON birth_place_source_records (verification_status, source_provider, entity_level);
