-- Permit country-specific administrative hierarchies without inventing an Indian-style tehsil.
-- India remains subject to a mandatory subdistrict/tehsil requirement.
ALTER TABLE birth_place_references
  ALTER COLUMN subdistrict_name DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'birth_place_india_requires_subdistrict'
      AND conrelid = 'birth_place_references'::regclass
  ) THEN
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
  END IF;
END $$;

COMMENT ON COLUMN birth_place_references.subdistrict_name IS
  'Nullable outside India when the country has no corresponding subdistrict level; mandatory for India.';
