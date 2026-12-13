-- Preserve reviewer and approver as separate immutable decision metadata.
ALTER TABLE panchang_observance_catalogue
  ADD COLUMN IF NOT EXISTS approved_by text,
  ADD COLUMN IF NOT EXISTS approved_at_utc timestamptz;

ALTER TABLE panchang_observance_catalogue
  ADD CONSTRAINT panchang_observance_approval_provenance_check
  CHECK (
    (release_status = 'approved'
      AND approved_by IS NOT NULL
      AND approved_at_utc IS NOT NULL
      AND approved_by <> nullif(entry->>'reviewerId',''))
    OR
    (release_status <> 'approved'
      AND approved_by IS NULL
      AND approved_at_utc IS NULL)
  );

COMMENT ON COLUMN panchang_observance_catalogue.approved_by IS
  'Authenticated Super Admin who approved this immutable observance version; distinct from reviewer.';
COMMENT ON COLUMN panchang_observance_catalogue.approved_at_utc IS
  'Canonical UTC timestamp for the independent approval decision.';
