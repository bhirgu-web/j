-- Store an explicit independent-review attestation for geographic identity.
ALTER TABLE birth_place_references
  ADD COLUMN IF NOT EXISTS verification_checklist jsonb;

COMMENT ON COLUMN birth_place_references.verification_checklist IS
  'Independent reviewer attestations for source identity, administrative hierarchy, coordinates and IANA timezone. This records human review; it is not an automated GIS validation result.';
