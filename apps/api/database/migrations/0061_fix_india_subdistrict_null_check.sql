-- Preserve migration 0043 as immutable. Replace its constraint through a
-- forward migration so databases that already recorded 0043 receive the fix.
-- NOT VALID avoids scanning legacy rows during deployment while enforcing the
-- rule for new and updated rows. Existing invalid rows require a separate audit
-- and remediation before this constraint can be validated.
ALTER TABLE birth_place_references
  DROP CONSTRAINT IF EXISTS birth_place_india_requires_subdistrict;

ALTER TABLE birth_place_references
  ADD CONSTRAINT birth_place_india_requires_subdistrict
  CHECK (
    country_code <> 'IN'
    OR (
      subdistrict_name IS NOT NULL
      AND length(btrim(subdistrict_name)) BETWEEN 2 AND 120
    )
  )
  NOT VALID;
