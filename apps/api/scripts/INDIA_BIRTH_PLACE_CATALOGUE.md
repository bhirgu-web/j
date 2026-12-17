# India birth-place candidate builder (file-only)

This tool creates a **pending candidate JSONL file** from manually downloaded
source extracts. It does not connect to Postgres, call an API, create records,
or mark a place verified.

## Inputs

1. LGD village CSV normalized to these exact columns:
   `village_code,village_name,subdistrict_code,subdistrict_name,district_code,district_name,state_code,state_name,village_status`
2. GeoNames India `IN.txt` tab-separated dump.
3. A human-reviewed crosswalk CSV with exact columns:
   `geoname_id,village_code,reviewed_subdistrict_code,locality_type,review_reference,reviewer_id,reviewed_at`

The builder supports two distinct reviewed crosswalk paths:

- `locality_type=village`: requires an exact `village_code` and matching `reviewed_subdistrict_code`.
- `locality_type=town` or `city`: requires an empty `village_code` and an exact `reviewed_subdistrict_code` present in the LGD hierarchy. It never assigns a town/city to a village record.

Urban crosswalks are a separate reviewer-prepared file/list using the same columns; include only verified locality-to-tehsil associations backed by explicit evidence. GeoNames populated-place feature codes are checked against the selected locality type. The crosswalk also requires an HTTPS evidence reference, reviewer identifier and ISO-8601 review timestamp. Candidate submission preserves these three fields in dedicated database columns and exposes them in the Admin pending queue. This records who reviewed the LGD-to-GeoNames mapping; it is not the later independent geographic verification. GeoNames administrative codes do not provide the required LGD subdistrict identity. No fuzzy matching or district-centroid fallback is performed. The review reference must identify the independent evidence used to associate the GeoNames feature with the LGD unit.

For urban localities, generate a reviewer worksheet from the GeoNames India extract:
`pnpm --filter @karma-phal/api catalogue:urban-crosswalk-template -- --geonames ./sources/IN.txt --source-url https://download.geonames.org/export/dump/IN.zip --release-date YYYY-MM-DD --out ./artifacts/india-urban-crosswalk-review.csv`.
It lists eligible populated-place features and their GeoNames/admin-code context, but deliberately leaves `locality_type`, `reviewed_subdistrict_code`, evidence URL, reviewer and review timestamp blank. A human must classify each locality as town or city and establish its exact LGD tehsil association from independent evidence. GeoNames admin codes are context only; they are not LGD codes. The worksheet does not perform matching or create candidates. It also writes a `.manifest.json` sidecar with the exact source SHA-256, stated release date, retrieval-generation timestamp, row count, source URL and GeoNames CC BY 4.0 attribution; enter the actual release date from the source and do not guess.

## Preflight checks

Run these read-only checks before building candidates:

- Rajasthan LGD inhabited-village CSV: `pnpm --filter @karma-phal/api catalogue:preflight-rajasthan -- --lgd ./sources/lgd-villages.csv`.
- GeoNames India extract: `pnpm --filter @karma-phal/api catalogue:preflight-geonames-india -- --geonames ./sources/IN.txt --source-url https://download.geonames.org/export/dump/IN.zip --release-date YYYY-MM-DD`.
- Automated checks: `pnpm --filter @karma-phal/api catalogue:preflight:test` and `pnpm --filter @karma-phal/api catalogue:preflight-geonames-india:test`.

Preflight validates file structure and source fields only. It does not prove that a GeoNames feature is the same real-world village as an LGD row; the evidence-backed, human-reviewed crosswalk remains mandatory. Keep the original source files and their SHA-256 hashes for provenance.

## Exact-name GeoNames review suggestions (Rajasthan pilot)

Before manually reviewing thousands of village rows, generate a separate suggestion worksheet from the official GeoNames India extract:

```sh
pnpm --filter @karma-phal/api catalogue:geonames-suggestions -- \\
  --lgd ./sources/lgd_villages_rajasthan_inhabited_builder_input.csv \\
  --geonames ./sources/IN.txt \\
  --out ./artifacts/rajasthan-geonames-name-suggestions.csv
```

This helper matches only normalized exact names (including GeoNames alternate names) and emits all matching GeoNames IDs with coordinates, elevation/DEM, timezone and GeoNames admin-code context. It labels zero, one and multiple matches separately. It does **not** populate the reviewed crosswalk, select a winner, infer a tehsil from GeoNames admin codes, or create candidates. Even a single exact-name match still requires a human to confirm settlement identity and the LGD hierarchy from independent evidence. Multiple matches must remain ambiguous until reviewed. No fuzzy or substring matching is performed.

Run its tests with `pnpm --filter @karma-phal/api catalogue:geonames-suggestions:test`.

## Run

```sh
pnpm --filter @karma-phal/api catalogue:build-india-candidates -- \
  --lgd ./sources/lgd-villages.csv \
  --geonames ./sources/IN.txt \
  --crosswalk ./sources/reviewed-crosswalk.csv \
  --lgd-source-url https://data.gov.in/catalog/local-government-directory-lgd \
  --lgd-release-date YYYY-MM-DD \
  --geonames-source-url https://download.geonames.org/export/dump/IN.zip \
  --geonames-release-date YYYY-MM-DD \
  --out ./artifacts/india-birth-place-candidates.jsonl
```

The command also writes `<out>.rejected.json` with a reason for each rejected
crosswalk row and `<out>.manifest.json` containing source URLs, explicitly
provided release dates, SHA-256 checksums of the exact input text, and required
attribution. Do not guess release dates: use the actual date recorded by each
source. Review all outputs before any separate import proposal.

## Admin submission and independent review

Each JSONL candidate uses the same field names accepted by the authenticated
Admin endpoint:

- `POST /api/v1/admin/locations/birth/references` (permission
  `locations:submit`). The Admin portal's **Birth Place Review** screen accepts
  a JSONL file or pasted JSONL lines and submits bounded batches of up to 100
  pending candidates. Failed rows are retained for correction/retry; unexpected
  server failures retain all unconfirmed rows.
- GeoNames submissions must include `importReviewReference`,
  `crosswalkReviewerId`, and `crosswalkReviewedAt`; migration
  `0065_birth_place_crosswalk_review_provenance.sql` stores these separately
  from the GeoNames provider URL.
- The Super Admin-only review queue is
  `GET /api/v1/admin/locations/birth/pending`. Verification is a separate
  `POST /api/v1/admin/locations/birth/references/:id/verify` operation and
  requires independent source, hierarchy, coordinate/elevation and timezone
  checks plus review notes. The submitter cannot verify their own candidate.

Submitting a candidate does not make it appear in Kundli/Panchang search.
Customer autocomplete reads only `verification_status = 'verified'`.


## Provenance and licensing

- LGD administrative codes and hierarchy: Ministry of Panchayati Raj,
  https://lgdirectory.gov.in/ (retain source download date and file checksum).
- GeoNames coordinates and feature names: https://www.geonames.org/ ,
  CC BY 4.0; attribution required. Keep the GeoNames ID and evidence URL.
- The database migration `0062_birth_place_geonames_source_provider.sql` adds `geonames` as an allowed source provider only.
  It does not insert candidate data.
- Candidate output always carries `verificationStatus: pending`. A candidate is accepted only when GeoNames supplies a finite elevation between -500 m and 9000 m in either its explicit elevation field or its DEM field. The builder prefers explicit elevation and falls back to the source-provided DEM value; it never fabricates sea-level `0` or omits elevation to bypass the Admin submission validator. A different authorized reviewer must independently verify source identity, hierarchy, coordinates, elevation and timezone before customer search can return a record.

Do not put downloaded source extracts or generated candidate files in Git.

## Obtaining the LGD source extract

The Ministry of Panchayati Raj dataset is also listed on the Government of
India Open Government Data (OGD) Platform:

- LGD catalogue: https://data.gov.in/catalog/local-government-directory-lgd
- LGD villages resource is listed in that catalogue and is updated monthly.
- LGD villages with PIN codes resource:
  https://data.gov.in/resource/local-government-directory-lgd-villages-pin-codes
  The resource requires selecting a State before preview/download.

For a Rajasthan pilot, obtain the current official village resource through
the OGD/LGD download interface, select Rajasthan where the resource requests
a state, and retain the original downloaded file, download date, source page,
and SHA-256 checksum outside Git. Normalize its columns into the exact
input schema above only after confirming the downloaded report's headers.
Do not substitute an unofficial mirror as the authoritative LGD source.
If the portal requires an interactive challenge or manual download, complete
that step manually; do not automate or bypass it.

The OGD listing confirms that the village directory is a Ministry of
Panchayati Raj dataset with monthly updates. Its administrative codes establish
the official hierarchy, but do not by themselves establish a village's
geographic coordinates. Coordinate/timezone association still requires the
separate reviewed GeoNames crosswalk and independent verification described
above.
