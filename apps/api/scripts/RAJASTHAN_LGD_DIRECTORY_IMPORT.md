# Rajasthan LGD village directory pilot

This importer loads the supplied normalized LGD village CSV into `birth_place_directory`, a searchable administrative directory shared by Kundli and local Panchang.

## Input

Use `lgd_villages_rajasthan_all.csv` from the supplied `karma_phal_rajasthan_lgd_normalized.zip`. This file preserves all three LGD statuses (Inhabitant, Un-Inhabitant, Forest), Hindi/local names, and official village, sub-district and district codes. The importer accepts the normalized builder CSV headers and ignores unrelated extra columns.

## Dry run

```bash
pnpm --filter @karma-phal/api locations:import-lgd -- /path/to/lgd_villages_rajasthan_all.csv
```

The dry run validates the complete CSV and reports row counts by LGD status. It does not connect to the database.

## Explicit database import

Only after a separately approved non-production database is prepared and migration `0073_lgd_administrative_place_directory.sql` is applied:

```bash
DATABASE_URL='...' LOCATION_IMPORT_ACTOR_USER_ID='...' \
LGD_DATASET_VERSION='2026-12-12' \
LGD_SOURCE_REFERENCE='User-provided normalized Rajasthan LGD extract' \
pnpm --filter @karma-phal/api locations:import-lgd -- /path/to/lgd_villages_rajasthan_all.csv --apply
```

The command is idempotent on `(source_provider,state_code,village_code)`, writes an audit event, and never inserts coordinates, elevation or timezone. It is restricted to Rajasthan state code `8`.

## Safety boundary

Rows in this directory are administrative-only search candidates. They are not verified birth places and cannot be selected for Kundli or Panchang calculation. The search API returns them separately as `directoryMatches`, with `calculationReady: false` and `coordinateStatus: not_provided_by_lgd`. A separate coordinate/elevation/timezone enrichment and independent review must create a verified `birth_place_references` record before astronomical calculation is enabled. No production import or migration was run as part of this code change.
