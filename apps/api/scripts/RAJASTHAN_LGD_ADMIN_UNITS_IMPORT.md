# Rajasthan LGD district and subdistrict pilot

This importer is intentionally limited to one configured state and two hierarchy levels: districts and subdistricts/tehsils. It does not import villages, coordinates, elevation, timezone, GeoNames matches, or verified birth locations.

## Inputs
- District CSV columns: `district_code,district_name` (optional `state_code,state_name,district_name_local,district_version`).
- Subdistrict CSV columns: `district_code,district_name,subdistrict_code,subdistrict_name` (optional `state_code,state_name,subdistrict_name_local,subdistrict_version`).
- If state columns are absent, trusted `LGD_STATE_CODE=8` and `LGD_STATE_NAME=Rajasthan` are used.
- The source dataset version defaults to `2026-12-12`; override only when the source release is confirmed.

## Dry run first
```sh
pnpm --filter @karma-phal/api locations:import-lgd-admin -- ./lgd_districts_rajasthan.csv ./lgd_subdistricts_rajasthan.csv --dry-run
```
Expected source counts: 41 districts and 425 subdistricts. The dry run validates unique identities, one-state scope and parent district relationships; it performs no database connection or writes.

## Apply (separate explicit operation)
```sh
pnpm --filter @karma-phal/api locations:import-lgd-admin -- ./lgd_districts_rajasthan.csv ./lgd_subdistricts_rajasthan.csv --apply
```
Apply requires `DATABASE_URL` and an active `LOCATION_IMPORT_ACTOR_USER_ID`. It upserts by the LGD source/state/type/code identity, updates only changed rows, and writes one audit log in the same transaction. It does not assign coordinates or calculation readiness.

Do not run the apply command until the dry-run report, staging schema, existing row counts and import actor have been independently checked. Staging first; live only after staging acceptance and after the correct live database is identified.
