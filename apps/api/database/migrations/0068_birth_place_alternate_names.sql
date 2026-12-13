-- Alternate names are searchable only through their canonical verified place.
-- Alias provenance is retained so regional/Hindi spellings can be reviewed independently.
CREATE TABLE IF NOT EXISTS birth_place_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  birth_place_id uuid NOT NULL REFERENCES birth_place_references(id) ON DELETE CASCADE,
  alias_text text NOT NULL CHECK (length(btrim(alias_text)) BETWEEN 2 AND 160),
  language_code text NOT NULL CHECK (language_code ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  source_reference text NOT NULL CHECK (length(btrim(source_reference)) BETWEEN 2 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (birth_place_id, language_code, alias_text)
);

CREATE INDEX IF NOT EXISTS birth_place_aliases_place_idx
  ON birth_place_aliases (birth_place_id);
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS birth_place_aliases_text_trgm_idx
  ON birth_place_aliases USING gin (alias_text gin_trgm_ops);

COMMENT ON TABLE birth_place_aliases IS
  'Reviewed alternate place names (including transliterations). An alias never makes a pending or rejected place publicly searchable.';
