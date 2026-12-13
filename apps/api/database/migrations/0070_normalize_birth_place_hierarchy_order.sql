-- Normalize canonical hierarchy ordering for existing birth-place records.
-- Display labels and validation consistently use locality -> country order.
-- This does not change verification status or make any pending record public.
UPDATE birth_place_references p
   SET administrative_hierarchy = ordered.hierarchy,
       updated_at = now()
  FROM (
    SELECT id,
           jsonb_agg(item ORDER BY
             CASE lower(item->>'level')
               WHEN 'locality' THEN 10
               WHEN 'village' THEN 10
               WHEN 'town' THEN 10
               WHEN 'city' THEN 10
               WHEN 'subdistrict' THEN 20
               WHEN 'tehsil' THEN 20
               WHEN 'taluka' THEN 20
               WHEN 'block' THEN 20
               WHEN 'district' THEN 30
               WHEN 'county' THEN 30
               WHEN 'administrative_area_2' THEN 30
               WHEN 'state' THEN 40
               WHEN 'province' THEN 40
               WHEN 'region' THEN 40
               WHEN 'administrative_area_1' THEN 40
               WHEN 'country' THEN 50
               ELSE 45
             END,
             ordinal
           ) AS hierarchy
      FROM birth_place_references source
      CROSS JOIN LATERAL jsonb_array_elements(source.administrative_hierarchy)
        WITH ORDINALITY AS entries(item, ordinal)
     GROUP BY id
  ) ordered
 WHERE p.id = ordered.id
   AND p.administrative_hierarchy IS DISTINCT FROM ordered.hierarchy;

COMMENT ON COLUMN birth_place_references.administrative_hierarchy IS
  'Canonical ordered hierarchy from locality through administrative parents to country. Ordering migration preserves verification status.';
