-- Prevent verified birth-place rows from bypassing the reviewer checklist.
-- NOT VALID preserves legacy verified rows while enforcing the rule on new/updated rows.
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
