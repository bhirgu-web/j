-- Enforce canonical birth-place linkage for every new Kundli record.
-- NOT VALID preserves any legacy rows while enforcing the rule on new writes.
ALTER TABLE kundli_records
  ADD COLUMN IF NOT EXISTS birth_place_reference_id uuid
  REFERENCES birth_place_references(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS kundli_records_birth_place_reference_idx
  ON kundli_records (birth_place_reference_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'kundli_records_birth_place_required'
      AND conrelid = 'kundli_records'::regclass
  ) THEN
    ALTER TABLE kundli_records
      ADD CONSTRAINT kundli_records_birth_place_required
      CHECK (birth_place_reference_id IS NOT NULL) NOT VALID;
  END IF;
END $$;

-- A place cannot be marked verified without an accountable reviewer and timestamp.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'birth_place_verified_requires_reviewer'
      AND conrelid = 'birth_place_references'::regclass
  ) THEN
    ALTER TABLE birth_place_references
      ADD CONSTRAINT birth_place_verified_requires_reviewer
      CHECK (
        verification_status <> 'verified'
        OR (verified_by_user_id IS NOT NULL AND verified_at IS NOT NULL)
      ) NOT VALID;
  END IF;
END $$;

COMMENT ON COLUMN kundli_records.birth_place_reference_id IS
  'Canonical selected place reference. Required for all new Kundli records; legacy rows may be backfilled before validating the constraint.';
