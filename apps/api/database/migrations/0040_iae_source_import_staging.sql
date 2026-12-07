-- Auditable, human-reviewed staging for official IMD/PAC Indian Astronomical Ephemeris table rows.
CREATE TABLE IF NOT EXISTS ephemeris_indian_source_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition text NOT NULL CHECK (edition ~ '^IAE-[0-9]{4}$'),
  reference_url text NOT NULL,
  source_file_name text NOT NULL,
  source_excerpt text NOT NULL,
  source_excerpt_sha256 char(64) NOT NULL,
  source_page integer NOT NULL CHECK (source_page BETWEEN 1 AND 1000),
  source_table text NOT NULL CHECK (length(source_table) BETWEEN 5 AND 200),
  epoch_julian_date double precision NOT NULL CHECK (epoch_julian_date BETWEEN 1000000 AND 3000000),
  time_scale text NOT NULL CHECK (time_scale = 'TT'),
  coordinate_origin text NOT NULL CHECK (coordinate_origin = 'geocentric'),
  frame text NOT NULL CHECK (frame IN ('tropical','sidereal')),
  reference_epoch text NOT NULL CHECK (reference_epoch = 'J2000.5'),
  longitude_type text NOT NULL CHECK (longitude_type IN ('apparent','astrometric','geometric')),
  ayanamsha text,
  planets jsonb NOT NULL CHECK (jsonb_typeof(planets) = 'object'),
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review','verified','rejected')),
  submitted_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  verified_by_user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
  verified_at timestamptz,
  review_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'verified' AND verified_by_user_id IS NOT NULL AND verified_at IS NOT NULL)
      OR status <> 'verified'),
  CHECK (frame <> 'sidereal' OR (ayanamsha IS NOT NULL AND length(trim(ayanamsha)) >= 2))
);
CREATE INDEX IF NOT EXISTS ephemeris_indian_import_status_created_idx
  ON ephemeris_indian_source_imports(status,created_at DESC);
CREATE INDEX IF NOT EXISTS ephemeris_indian_import_edition_epoch_idx
  ON ephemeris_indian_source_imports(edition,epoch_julian_date);

COMMENT ON TABLE ephemeris_indian_source_imports IS
 'Research-only IMD/PAC source table staging. Entries remain pending_review until a Super Admin verifies the official publication page, table heading, excerpt and conventions. This is not an automated PDF parser.';
