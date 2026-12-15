-- Verified calculation locations must retain the geographic evidence used by the reviewer.
-- Do not let the legacy elevation default silently invent sea-level elevation.
ALTER TABLE birth_place_references ALTER COLUMN elevation_meters DROP DEFAULT;
-- Older verified rows missing any required field are returned to the review queue.
UPDATE birth_place_references
   SET verification_status = 'needs_review',
       updated_at = now()
 WHERE verification_status = 'verified'
   AND NOT COALESCE((
     source_evidence_url ~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#]|$)'
     AND latitude IS NOT NULL
     AND latitude BETWEEN -90 AND 90
     AND longitude IS NOT NULL
     AND longitude BETWEEN -180 AND 180
     AND elevation_meters IS NOT NULL
     AND elevation_meters BETWEEN -500 AND 9000
     AND NULLIF(BTRIM(time_zone), '') IS NOT NULL
     AND verification_checklist -> 'elevation' = 'true'::jsonb
   ), false);

-- Protect against alternate write paths bypassing the admin service checks.
ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_verified_requires_geographic_evidence
  CHECK (
    verification_status <> 'verified'
    OR COALESCE((
      source_evidence_url ~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#]|$)'
      AND latitude IS NOT NULL
      AND latitude BETWEEN -90 AND 90
      AND longitude IS NOT NULL
      AND longitude BETWEEN -180 AND 180
      AND elevation_meters IS NOT NULL
      AND elevation_meters BETWEEN -500 AND 9000
      AND NULLIF(BTRIM(time_zone), '') IS NOT NULL
      AND verification_checklist -> 'elevation' = 'true'::jsonb
    ), false)
  ) NOT VALID;
