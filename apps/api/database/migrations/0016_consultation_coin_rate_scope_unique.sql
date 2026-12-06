-- One configuration row per service, optional Pandit override, and consultation mode.
-- The all-zero UUID is reserved as the NULL/default Pandit scope for this index only.
CREATE UNIQUE INDEX consultation_coin_rates_scope_unique_idx
  ON consultation_coin_rates(service_id, COALESCE(pandit_profile_id, '00000000-0000-0000-0000-000000000000'::uuid), consultation_mode);
