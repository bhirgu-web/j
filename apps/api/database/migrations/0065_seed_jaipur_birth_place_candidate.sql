-- Add a sourced Jaipur city candidate to the review queue.
-- This is deliberately NOT verified and therefore is not exposed by public place search.
-- Coordinates/elevation are taken from the Government of Rajasthan Jaipur Metro Phase II DPR.
INSERT INTO birth_place_references (
  locality_name, locality_type, subdistrict_name, district_name, state_province_name,
  country_name, country_code, administrative_hierarchy, latitude, longitude,
  elevation_meters, time_zone, source_provider, source_place_id, source_evidence_url,
  verification_status
)
VALUES (
  'Jaipur', 'city', 'Jaipur', 'Jaipur', 'Rajasthan',
  'India', 'IN',
  '[{"level":"country","name":"India"},{"level":"state","name":"Rajasthan"},{"level":"district","name":"Jaipur"},{"level":"subdistrict","name":"Jaipur"},{"level":"locality","name":"Jaipur"}]'::jsonb,
  26.92, 75.82, 431, 'Asia/Kolkata',
  'government_registry', 'rajasthan-metro-dpr-jaipur-city-2012',
  'https://www.tourism.rajasthan.gov.in/content/dam/transport/metro/Project/DPR%20Phase%20II/DPR%20Phase%20II.pdf',
  'pending'
)
ON CONFLICT (source_provider, source_place_id) DO NOTHING;

COMMENT ON TABLE birth_place_references IS
  'Canonical geographic references. Seeded place candidates remain pending until independently reviewed; only verified references are available to public search.';
