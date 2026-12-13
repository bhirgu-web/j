-- Reviewed aliases must carry explicit reviewer provenance before they can be searched.
ALTER TABLE birth_place_aliases
  ADD COLUMN reviewed_by_user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
  ADD COLUMN reviewed_at timestamptz;

ALTER TABLE birth_place_aliases
  ADD CONSTRAINT birth_place_aliases_review_provenance_check
  CHECK (reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL);

CREATE INDEX IF NOT EXISTS birth_place_aliases_reviewed_place_idx
  ON birth_place_aliases (birth_place_id, reviewed_at DESC);
