-- Legacy verified rows without complete reviewer attestations must not remain public.
-- Move them back to the review queue so they can be independently re-verified.
UPDATE birth_place_references
   SET verification_status = 'needs_review',
       updated_at = now()
 WHERE verification_status = 'verified'
   AND NOT (
     verification_checklist IS NOT NULL
     AND jsonb_typeof(verification_checklist) = 'object'
     AND verification_checklist -> 'sourceIdentity' = 'true'::jsonb
     AND verification_checklist -> 'administrativeHierarchy' = 'true'::jsonb
     AND verification_checklist -> 'coordinates' = 'true'::jsonb
     AND verification_checklist -> 'timeZone' = 'true'::jsonb
   );

-- Prevent verified birth-place rows from bypassing the reviewer checklist.
ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_verified_requires_geographic_checklist
  CHECK (
    verification_status <> 'verified'
    OR (
      verification_checklist IS NOT NULL
      AND jsonb_typeof(verification_checklist) = 'object'
      AND verification_checklist -> 'sourceIdentity' = 'true'::jsonb
      AND verification_checklist -> 'administrativeHierarchy' = 'true'::jsonb
      AND verification_checklist -> 'coordinates' = 'true'::jsonb
      AND verification_checklist -> 'timeZone' = 'true'::jsonb
    )
  ) NOT VALID;
