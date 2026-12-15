-- Rajasthan pilot administrative directory. This is separate from geocoded birth-place references.
-- District/subdistrict names are searchable metadata only; never calculation-ready.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS birth_place_admin_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_provider text NOT NULL CHECK (source_provider = 'lgd'),
  unit_type text NOT NULL CHECK (unit_type IN ('district','subdistrict','local_body')),
  state_code text NOT NULL,
  state_name text NOT NULL,
  district_code text,
  district_name text,
  unit_code text NOT NULL,
  parent_unit_code text,
  unit_name text NOT NULL CHECK (length(btrim(unit_name)) BETWEEN 2 AND 160),
  unit_name_local text CHECK (unit_name_local IS NULL OR length(unit_name_local) <= 160),
  unit_version text,
  dataset_version text NOT NULL,
  dataset_license text,
  source_reference text NOT NULL,
  calculation_ready boolean NOT NULL DEFAULT false CHECK (calculation_ready = false),
  imported_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(source_provider,state_code,unit_type,unit_code)
);
CREATE INDEX IF NOT EXISTS birth_place_admin_units_name_trgm_idx
  ON birth_place_admin_units USING gin (lower(unit_name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS birth_place_admin_units_local_name_trgm_idx
  ON birth_place_admin_units USING gin (lower(unit_name_local) gin_trgm_ops)
  WHERE unit_name_local IS NOT NULL;
CREATE INDEX IF NOT EXISTS birth_place_admin_units_hierarchy_idx
  ON birth_place_admin_units (state_code,district_code,unit_type,unit_code);
COMMENT ON TABLE birth_place_admin_units IS
  'LGD district/subdistrict/local-body administrative names; not geocodes or calculation-ready birth locations.';
