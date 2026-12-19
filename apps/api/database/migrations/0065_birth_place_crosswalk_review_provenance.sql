-- Preserve the human-reviewed LGD ↔ GeoNames crosswalk provenance on each pending candidate.
-- This is separate from source_evidence_url (the provider's own place record)
-- and from the later independent geographic verification checklist.
ALTER TABLE birth_place_references
  ADD COLUMN IF NOT EXISTS crosswalk_review_reference text,
  ADD COLUMN IF NOT EXISTS crosswalk_reviewer_id text,
  ADD COLUMN IF NOT EXISTS crosswalk_reviewed_at timestamptz;

ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_crosswalk_review_provenance_complete
  CHECK (
    (
      crosswalk_review_reference IS NULL
      AND crosswalk_reviewer_id IS NULL
      AND crosswalk_reviewed_at IS NULL
    )
    OR
    (
      crosswalk_review_reference IS NOT NULL
      AND crosswalk_reviewer_id IS NOT NULL
      AND crosswalk_reviewed_at IS NOT NULL
    )
  )
  NOT VALID;

ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_geonames_requires_crosswalk_review
  CHECK (
    source_provider <> 'geonames'
    OR (
      crosswalk_review_reference IS NOT NULL
      AND crosswalk_reviewer_id IS NOT NULL
      AND crosswalk_reviewed_at IS NOT NULL
    )
  )
  NOT VALID;

COMMENT ON COLUMN birth_place_references.crosswalk_review_reference IS
  'HTTPS evidence used by a human reviewer to associate the locality with the LGD administrative unit; distinct from provider source evidence.';
COMMENT ON COLUMN birth_place_references.crosswalk_reviewer_id IS
  'Identifier of the reviewer who approved the LGD-to-provider crosswalk; this reviewer is not the independent geographic verifier.';
COMMENT ON COLUMN birth_place_references.crosswalk_reviewed_at IS
  'Timestamp when the LGD-to-provider crosswalk was reviewed.';
