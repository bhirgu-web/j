# API application

NestJS + TypeScript API foundation.

## Development

From the repository root:

```bash
pnpm install
pnpm dev:api
```

The API listens on port 4000 by default and uses the `/api/v1` prefix.

## Health endpoints

- `GET /api/v1/health/live` — process liveness; does not require a database.
- `GET /api/v1/health/ready` — readiness; returns HTTP 503 until PostgreSQL is configured and reachable.

## PostgreSQL

Set `DATABASE_URL` in your local environment after provisioning a dedicated project database. Then run:

```bash
pnpm --filter @karma-phal/api db:migrate
```

The migration runner uses a PostgreSQL advisory lock and records applied migration names in `schema_migrations`. Review migrations and test them against a non-production database before production.

No database URL or production credentials belong in Git.

## Rajasthan / Jaipur place-data review

The normalized Rajasthan LGD pilot is supplied as three separate administrative extracts: districts, subdistricts, and villages. Run all three in dry-run mode first:

```bash
pnpm --filter @karma-phal/api locations:import-lgd-admin <districts.csv> <subdistricts.csv> --dry-run
pnpm --filter @karma-phal/api locations:import-lgd <inhabited-villages.csv> --dry-run
```

The village parser accepts either builder-ready rows with state columns or a raw single-state extract with trusted state context. The administrative parser also supports multi-state files when both `state_code` and `state_name` are present; state-scoped LGD identities prevent same-numbered district/subdistrict codes in different states from colliding. The current write-enabled pilot commands remain Rajasthan-scoped. Do not run `--apply` against production without explicit approval.

The Rajasthan LGD hierarchy import and GeoNames geographic enrichment are separate stages. LGD supplies administrative hierarchy; it does not supply verified coordinates, elevation, or timezone. A GeoNames match is only a sourced candidate and must not be promoted to a calculation-ready birth place until the independent review workflow records its evidence and approval.

Validate the Jaipur human-reviewed crosswalk without database writes:

```bash
pnpm --filter @karma-phal/api locations:review-jaipur-geonames <jaipur-lgd-villages.csv> <jaipur-geonames-crosswalk.csv> --dry-run
```

Resolve reviewed GeoNames IDs from the official `allCountries.txt` tab-separated gazetteer using a streaming reader (the global file is not loaded into memory):

```bash
pnpm --filter @karma-phal/api locations:resolve-jaipur-geonames <jaipur-lgd-villages.csv> <jaipur-geonames-crosswalk.csv> <GeoNames-allCountries.txt> <candidate-report.json> --dry-run
```

The candidate report is a local validation artifact only. The command refuses `--apply`, performs zero database writes, preserves unresolved and rejected mappings, and marks every resolved record `candidate_needs_independent_review` with `calculationReady: false`. A name mismatch is surfaced for manual review; it is not auto-corrected. GeoNames timezone strings are checked against the runtime IANA timezone database, but the match still requires independent geographic review. GeoNames elevation and DEM remain separate fields.

The current Jaipur crosswalk template has no completed human-reviewed mappings, so the resolver cannot produce real village candidates until the reviewer fills the required GeoNames ID, HTTPS evidence reference, reviewer ID, and timestamp for each mapped village. Never fabricate these values.
