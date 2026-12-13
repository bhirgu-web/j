# Birth location candidate data import

This offline ingestion path prepares a shared Kundli/Panchang place directory. It is separate from API startup and is dry-run by default.

## Input

UTF-8 JSON Lines (`.jsonl`), one fully enriched candidate per line. Each row must include all fields accepted by `validateResolvedBirthLocation`, plus:

- `sourceProvider`: `geonames` or `government_registry`
- `sourcePlaceId`: stable upstream identity
- `sourceEvidenceUrl`: HTTPS URL to the exact source record/publication
- `datasetVersion`: source dataset release/version
- `datasetLicense`: required to be `CC BY 4.0` for GeoNames

Required geographic fields include locality/type, locality-to-country hierarchy, district, state/province, country/ISO code, latitude, longitude, elevation, IANA timezone and source identity. Indian rows must contain a real subdistrict/tehsil hierarchy entry. Do not invent missing geography to satisfy validation.

## Source quality and attribution

GeoNames data is licensed under CC BY 4.0 and requires attribution. The importer records dataset version, licence, provider identity and evidence URL. GeoNames is a broad gazetteer, not an official Indian village-boundary/LGD authority. For India village and tehsil coverage, enrich with current Local Government Directory administrative codes and independently sourced coordinates/timezone. Do not describe GeoNames alone as official LGD verification.

## Dry run

From the repository root:

```sh
pnpm --filter @karma-phal/api locations:import -- ./path/to/candidates.jsonl
```

This validates the entire file and performs no database writes.

## Explicit write mode

Only after reviewing the exact file, source licences, target environment and actor identity:

```sh
LOCATION_IMPORT_ACTOR_USER_ID=<active-user-uuid> DATABASE_URL=<dedicated-database-url> \
  pnpm --filter @karma-phal/api locations:import -- ./path/to/candidates.jsonl --apply
```

The script inserts every row as `pending`, skips duplicate provider/source IDs, and writes one audit event in the same transaction. It never marks a place verified. An independent reviewer must verify source identity, administrative hierarchy, coordinates and timezone before public search returns it.

Do not run this against production or another project without explicit approval. No dataset is bundled in this repository and CI does not perform a location import.
