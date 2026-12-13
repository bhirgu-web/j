-- Durable, versioned Panchang observance catalogue.
-- Each version is immutable; review/approval is represented by a new version.
CREATE TABLE IF NOT EXISTS panchang_observance_catalogue (
  observance_id text NOT NULL CHECK (observance_id ~ '^[a-z0-9]+([.-][a-z0-9]+)*$'),
  version text NOT NULL CHECK (version ~ '^[0-9]+[.][0-9]+[.][0-9]+
  profile_kind text NOT NULL CHECK (profile_kind IN ('local_location','rashtriya_central_station')),
  region_codes text[] NOT NULL CHECK (cardinality(region_codes) > 0),
  release_status text NOT NULL CHECK (release_status IN ('research_only','practitioner_review','approved','deprecated')),
  source_reference_ids text[] NOT NULL DEFAULT '{}',
  entry jsonb NOT NULL CHECK (jsonb_typeof(entry) = 'object'),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (observance_id, version),
  CHECK (
    release_status <> 'approved'
    OR (cardinality(source_reference_ids) > 0
        AND nullif(entry->>'reviewerId','') IS NOT NULL
        AND nullif(entry->>'reviewedAtUtc','') IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS panchang_observance_profile_region_status_idx
  ON panchang_observance_catalogue (profile_kind, release_status);
CREATE INDEX IF NOT EXISTS panchang_observance_regions_gin_idx
  ON panchang_observance_catalogue USING gin (region_codes);
CREATE OR REPLACE FUNCTION prevent_panchang_observance_version_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Panchang observance versions are immutable; create a new version';
END;
$$;
DROP TRIGGER IF EXISTS panchang_observance_immutable_version
  ON panchang_observance_catalogue;
CREATE TRIGGER panchang_observance_immutable_version
  BEFORE UPDATE OR DELETE ON panchang_observance_catalogue
  FOR EACH ROW EXECUTE FUNCTION prevent_panchang_observance_version_mutation();
),
  profile_kind text NOT NULL CHECK (profile_kind IN ('local_location','rashtriya_central_station')),
  region_codes text[] NOT NULL CHECK (cardinality(region_codes) > 0),
  release_status text NOT NULL CHECK (release_status IN ('research_only','practitioner_review','approved','deprecated')),
  source_reference_ids text[] NOT NULL DEFAULT '{}',
  entry jsonb NOT NULL CHECK (jsonb_typeof(entry) = 'object'),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (observance_id, version),
  CHECK (
    release_status <> 'approved'
    OR (cardinality(source_reference_ids) > 0
        AND nullif(entry->>'reviewerId','') IS NOT NULL
        AND nullif(entry->>'reviewedAtUtc','') IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS panchang_observance_profile_region_status_idx
  ON panchang_observance_catalogue (profile_kind, release_status);
CREATE INDEX IF NOT EXISTS panchang_observance_regions_gin_idx
  ON panchang_observance_catalogue USING gin (region_codes);
CREATE OR REPLACE FUNCTION prevent_panchang_observance_version_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Panchang observance versions are immutable; create a new version';
END;
$$;
DROP TRIGGER IF EXISTS panchang_observance_immutable_version
  ON panchang_observance_catalogue;
CREATE TRIGGER panchang_observance_immutable_version
  BEFORE UPDATE OR DELETE ON panchang_observance_catalogue
  FOR EACH ROW EXECUTE FUNCTION prevent_panchang_observance_version_mutation();
