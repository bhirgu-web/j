-- Record who submitted each candidate and require a different reviewer for new verifications.
ALTER TABLE birth_place_references
  ADD COLUMN IF NOT EXISTS submitted_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'birth_place_distinct_submitter_reviewer'
      AND conrelid = 'birth_place_references'::regclass
  ) THEN
    ALTER TABLE birth_place_references
      ADD CONSTRAINT birth_place_distinct_submitter_reviewer
      CHECK (
        verification_status <> 'verified'
        OR submitted_by_user_id IS NULL
        OR verified_by_user_id IS DISTINCT FROM submitted_by_user_id
      ) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS birth_place_references_submitter_idx
  ON birth_place_references (submitted_by_user_id)
  WHERE submitted_by_user_id IS NOT NULL;
