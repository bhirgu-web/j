-- Research-only ephemeris comparison lab. No provider data is fabricated or fetched by this migration.
CREATE TABLE IF NOT EXISTS ephemeris_research_comparisons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comparison_label text NOT NULL DEFAULT '',
  epoch_julian_date double precision NOT NULL CHECK (epoch_julian_date BETWEEN 1000000 AND 3000000),
  time_scale text NOT NULL CHECK (time_scale IN ('UTC','TT','TDB')),
  coordinate_origin text NOT NULL CHECK (coordinate_origin IN ('geocentric','topocentric')),
  latitude double precision,
  longitude double precision,
  elevation_meters double precision,
  location_reference_id uuid REFERENCES birth_place_references(id) ON DELETE RESTRICT,
  frame text NOT NULL CHECK (frame IN ('tropical','sidereal')),
  reference_epoch text NOT NULL CHECK (reference_epoch IN ('J2000.5','ECLIPTIC_OF_DATE_IAU76_80')),
  longitude_type text NOT NULL CHECK (longitude_type IN ('apparent','astrometric','geometric')),
  ayanamsha text,
  jpl_ephemeris_id text NOT NULL,
  jpl_ephemeris_version text NOT NULL,
  indian_ephemeris_id text NOT NULL,
  indian_ephemeris_version text NOT NULL,
  observations jsonb NOT NULL,
  angular_differences jsonb NOT NULL,
  notes text NOT NULL DEFAULT '',
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ephemeris_research_created_idx
  ON ephemeris_research_comparisons(created_at DESC);
CREATE INDEX IF NOT EXISTS ephemeris_research_creator_idx
  ON ephemeris_research_comparisons(created_by_user_id, created_at DESC);

INSERT INTO permissions (code,label,description) VALUES
 ('research:read','Read ephemeris research','View ephemeris source metadata and research comparisons.'),
 ('research:compare','Compare ephemeris observations','Compare independently sourced planetary longitude observations.'),
 ('research:submit','Submit research observations','Save research comparisons and notes.'),
 ('research:manage','Manage research records','Review and manage research submissions.'),
 ('research:configure','Configure research sources','Control approved ephemeris source and version registry.')
ON CONFLICT (code) DO NOTHING;

-- Pandit/Jyotishi may read, compare and submit research. This never grants customer publication.
INSERT INTO role_permissions (role_id,permission_code)
SELECT r.id,p.code FROM roles r
CROSS JOIN (VALUES ('research:read'),('research:compare'),('research:submit')) AS p(code)
WHERE r.code IN ('pandit','jyotishi')
ON CONFLICT DO NOTHING;

-- Admin can review/manage research records; source configuration remains Super Admin-only.
INSERT INTO role_permissions (role_id,permission_code)
SELECT r.id,p.code FROM roles r
CROSS JOIN (VALUES ('research:read'),('research:manage')) AS p(code)
WHERE r.code='admin'
ON CONFLICT DO NOTHING;

-- Explicitly grant all research capabilities to Super Admin, independent of older role grants.
INSERT INTO role_permissions (role_id,permission_code)
SELECT r.id,p.code FROM roles r
CROSS JOIN (VALUES ('research:read'),('research:compare'),('research:submit'),('research:manage'),('research:configure')) AS p(code)
WHERE r.code='super_admin'
ON CONFLICT DO NOTHING;

COMMENT ON TABLE ephemeris_research_comparisons IS
 'Research-only comparison store. JPL Horizons observations may be fetched live; IMD/PAC IAE observations are manually source-verified. This table is not an ISRO service or a Jyotish calculation engine.';
