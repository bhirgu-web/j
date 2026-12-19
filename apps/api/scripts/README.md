# Rajasthan birth-location source decision (approved)

The Rajasthan birth-location implementation does **not** use or depend on e-Dharti. e-Dharti is out of scope and must not be added as a required source, provider, adapter, API dependency, or fallback.

- **LGD is the primary administrative identity source** for Rajasthan district, subdistrict/tehsil and village names, native codes, and parent hierarchy. Preserve LGD source-native identifiers and dataset version.
- **Survey of India (SOI) is secondary QA evidence** for village boundary and administrative cross-checks. SOI polygon IDs/codes remain in their own namespace and are never assumed to be LGD identifiers.
- **GeoNames is a candidate discovery source** for additional locality names and coordinate leads. It is not the administrative master and never auto-approves a coordinate.
- **Bhunaksha may provide supporting boundary/point evidence** when the source layer, CRS and feature semantics are documented. Do not assume every point layer feature is a settlement centre.
- **Google Maps and OpenStreetMap are optional secondary references only**, not canonical village identity sources and not automatic fallbacks.

Administrative identity approval and coordinate approval are separate. A matching LGD village code does not establish a settlement coordinate. Never substitute a polygon centroid, parcel/khasra point, nearby POI, or arbitrary map pin for a verified settlement centre. Preserve source coordinates, CRS, feature/point role, source version and evidence; unverified coordinates remain pending and are excluded from calculation-ready records.

The existing source-record importer supports LGD and SOI source-native JSONL records for staging evidence only. It does not publish records to birth-place search or Jyotish calculations. GeoNames candidates remain in their separate pending review workflow. No source import, database write, deployment or merge is authorized by this policy note.

---

# Manual Super Admin bootstrap

`pnpm --filter @karma-phal/api admin:bootstrap` runs `scripts/bootstrap-admin.ts` as a one-off CLI task. It is not part of API startup and must never be exposed as an HTTP endpoint.

## Staging-only operating procedure

1. Confirm the selected Render service is the Karma Phal Jyotish **staging API** and verify its database is the staging database. Do not run this procedure against production or Silku resources.
2. Use a private Render Shell/session or another approved private execution environment. Do not put credentials in Git, PR comments, chat, shell command arguments, build logs, or public environment output.
3. Supply `DATABASE_URL`, `ADMIN_BOOTSTRAP_USERNAME`, and a newly generated temporary `ADMIN_BOOTSTRAP_PASSWORD` only through that private environment. Do not reuse a password previously shared in chat.
4. Run the command once. The script refuses an existing username, hashes the password with the application's password hasher, creates an active account with `must_change_password=true`, and writes an audit record in a transaction.
5. Verify the account through the protected provisioned-account audit endpoint after the API containing that endpoint has been deployed. The endpoint intentionally does not reveal passwords or password hashes.
6. Sign in through the Super Admin portal and immediately change the temporary password. Password change revokes existing sessions; sign in again with the new password.
7. Remove the temporary bootstrap variables from the private environment after successful creation.

The bootstrap script performs a database write. Do not run this procedure until the operator has explicitly approved the target environment and account details. This document does not authorize a deployment or account creation.


# GeoNames India birth-location candidate import

This importer consumes the GeoNames `IN.txt` tab-separated dump. Its `--geonames-admin1-code` filter uses GeoNames ADM1 identifiers, not Local Government Directory (LGD) state codes; these code systems must never be mixed. It resolves India locality rows against ADM1 (state), ADM2 (district), and ADM3 (subdistrict/tehsil) rows in the same file. It skips any locality without all three matching administrative records, valid coordinates, or an IANA timezone.

The importer is intentionally **dry-run by default**. It does not update existing rows. With `--apply`, it inserts candidates using `source_provider='geonames'` and `verification_status='pending'`; the normal birth-location review workflow remains the only path to public visibility. It does not mark any imported row verified. The source-record importer processes the complete file in a single PostgreSQL transaction. It writes a `birth_place_source_records.import` audit entry in the same transaction as the source rows; the audit metadata is finalized with the file hash and row counts before commit. Any invalid record or database error aborts the import and rolls back all source rows and the success audit entry. After rollback, the importer attempts a separate `birth_place_source_records.import_failed` audit entry. Duplicate source identities remain safe to rerun through `ON CONFLICT DO NOTHING`; `inserted` counts only newly created rows. A failed-audit write is best-effort and never masks the original import error.


## Practical locality matching and Jyotish coordinate policy

The crosswalk is a review aid, not an identity oracle. Apply the following policy when comparing GeoNames, LGD and legacy Survey of India (SOI) records:

- **Acceptable name variation:** case, punctuation, spacing, diacritics, transliteration and clear spelling variants may be accepted when the administrative identity and geographic evidence agree. Preserve the original GeoNames name; record the LGD preferred name and accepted alias separately. Do not silently replace source labels.
- **Hamlet / dhani / nagla names:** a GeoNames populated place may be a hamlet or named settlement within an LGD revenue village. It may be accepted as a distinct locality under the parent LGD village only when the same village-code lineage and point-in-polygon evidence support that parent relationship. Preserve its own GeoNames ID and name; do not relabel it as the parent village.
- **Multiple GeoNames IDs in one LGD village:** do not deduplicate solely because the LGD village code is the same. Keep separate candidates when names or coordinates indicate distinct hamlets/localities. Flag same-name, near-identical-coordinate records for duplicate review; never choose an ID automatically.
- **Coordinate differences:** do not apply an arbitrary kilometre tolerance and do not snap source coordinates to a village centroid. Preserve the original GeoNames latitude/longitude. A small coordinate difference may be accepted only when the locality identity, parent village, and current administrative geography are consistent. Record the coordinate delta and its calculated effect on the relevant Jyotish outputs before accepting it for calculation use.
- **Jyotish calculation quality:** location matching approval and calculation suitability are separate decisions. Longitude changes local solar time (approximately 4 minutes per degree of longitude); latitude and longitude together affect sunrise/sunset, ascendant and house calculations. Do not assume every small-looking map distance is negligible. If the calculated output delta exceeds the product's approved calculation tolerance, keep the candidate pending or use a better-verified coordinate.
- **Hard blockers:** wrong state/district/subdistrict, invalid coordinates/timezone, point outside the supported parent geography, or no defensible locality identity. A name similarity score alone is never sufficient.
- **Evidence tiers:** Tier A = strong cross-source candidate for manual review, not verified; Tier B = plausible alias/hamlet or spelling candidate requiring review; Tier C = weak/ambiguous candidate and excluded from an import allowlist. Only the normal authorized verification workflow may set `verification_status='verified'`.

No numeric distance or Jyotish-output tolerance is implied by this policy. Such thresholds must be explicitly approved and tested against the application's sunrise/sunset and chart calculations before they are used as automatic acceptance rules. All newly imported candidates remain `pending`.

## Staging-only procedure

1. Confirm the selected API/database is Karma Phal **staging**, never production.
2. Upload `IN.txt` to a private execution environment accessible to the API script. Do not commit the dataset or database credentials.
3. Apply migrations through the normal staging deployment/migration process.
4. Run a bounded dry run for Rajasthan populated-place candidates (including generic populated places, not only administrative seats): `pnpm --filter @karma-phal/api locations:import:geonames -- --input=/absolute/path/IN.txt --geonames-admin1-code=24 --feature-codes=PPL,PPLA,PPLA2,PPLA3,PPLA4,PPLC,PPLG,PPLL`. All GeoNames populated-place feature codes (`PPL`, `PPLL`, `PPLA*`, `PPLC`, `PPLG`) are conservatively classified as `other`; administrative-seat/government feature codes do not prove a locality is a city or town. Do not infer village/town/city from the GeoNames feature code. Cross-check names and hierarchy against the current official LGD district/sub-district/village datasets before any apply run.
5. For a reviewed, bounded batch, prepare a private UTF-8 text file with exactly one numeric GeoNames ID per line. Pass it as `--geonames-id-allowlist=/absolute/path/ids.txt`. The importer rejects duplicate/non-numeric IDs and, before any allowlisted insert, verifies that every ID resolves to an eligible source row under the requested ADM1 and feature filters. The allowlist batch is held until that full validation succeeds.
6. Run the dry-run with the allowlist first and confirm `allowlistSize` equals `allowlistMatched` and `candidates` equals the approved ID count. For the current audited Rajasthan batch, the supplied candidate allowlist contains 1,594 unique IDs; the accompanying review CSV is a separate audit artifact and is not read directly by the importer.
7. Only after approving the exact dry-run, run the same command with `--apply --confirm-staging`, the same explicit allowlist, `KARMA_PHAL_ENV=staging`, `KARMA_PHAL_STAGING_DATABASE_URL` set to the approved staging connection string, and `DATABASE_URL` exactly equal to that allowlisted value. Never set these markers or the staging allowlist to production credentials. `--apply` now requires a two-digit GeoNames ADM1 code, an explicit feature-code list, and an ID allowlist; do not run an unbounded state-wide apply.
8. Verify inserted counts, source uniqueness and pending status in staging. Independently review candidates in the admin workflow before marking any as verified.

Never use a production database URL for this command. The script is idempotent by GeoNames ID and does not overwrite an existing source record.

## Multi-source Rajasthan location rollout

The Rajasthan rollout is intentionally multi-source. Source identifiers are provenance labels, not a ranking and not proof that a coordinate is suitable for Jyotish calculations.

| Source provider | Intended role | Important limitation |
| --- | --- | --- |
| `lgd` | District / sub-district / village administrative codes and hierarchy cross-reference | LGD identity does not itself provide a verified settlement coordinate. |
| `survey_of_india` | Village boundary and administrative-code cross-check where a matching official dataset is available | Polygon identity does not establish that its centroid is a village habitation point. Duplicate or ambiguous codes must remain unresolved. |
| `geonames` | Locality-name and coordinate candidates | Candidate coordinates remain pending until locality identity and point meaning are reviewed. |
| `government_registry` | Other explicitly identified government datasets | Store the actual dataset name, version and source record ID in evidence; this generic provider label is not sufficient provenance by itself. |
| `openstreetmap` / `google_maps` | Optional secondary discovery or comparison only | Never silently override a government administrative identity or a reviewed calculation coordinate. |

### Import and publication rules

1. Preserve each source's native record ID and original name. Keep crosswalk codes in their own namespace; GeoNames ADM codes, LGD codes and SOI *_LGD attributes are not interchangeable.
2. Keep administrative identity, coordinate provenance and calculation approval as separate fields/states. A successful name/code match does not verify latitude/longitude.
3. Do not calculate a village coordinate by taking an arbitrary polygon centroid, khasra/parcel point, map POI or nearby settlement point.
4. Retain source coordinates unchanged with source version/date, coordinate reference system (CRS), point-feature meaning and evidence URL/document where available.
5. Duplicate codes, one-to-many matches, missing hierarchy and uncertain point semantics must be imported to a review queue or excluded from the calculation-ready dataset; never resolve them by choosing the first row.
6. All new or changed coordinates remain pending until the authorized review process approves both locality identity and coordinate suitability. Existing verification workflow remains the only publication path.
7. The current GeoNames importer is only the first bounded candidate importer. LGD and SOI source labels are now accepted by the domain model and database constraint; dedicated source adapters and validated input contracts still need to be implemented before those datasets can be imported automatically.
8. Production imports and deployments are separate release actions. This branch change does not authorize a staging/production database write, migration run, PR merge or deployment.
 
### Normalized LGD / SOI source-record import

The source-record adapter accepts UTF-8 JSONL, one source-native record per line. Coordinates are optional and must be represented as both `latitude` and `longitude`, or both omitted/null. Example:

```json
{"sourceProvider":"lgd","sourceDataset":"LGD_Rajasthan_District_Subdistrict_Village_Hierarchy","sourceVersion":"2026-12-17","sourceRecordId":"village:80125","entityLevel":"village","parentSourceRecordId":"subdistrict:607","name":"Watika","stateCode":"08","districtCode":"86","subdistrictCode":"607","villageCode":"80125","rawRecord":{"source_native_record_id":"80125","village_status":"Inhabitant","village_name_local":"वाटिका"}}
```

Run validation only (no database connection or write):

```sh
pnpm --filter @karma-phal/api locations:import:source-records -- --input=/absolute/path/normalized.jsonl
```

The command is dry-run by default. It validates every non-empty line, prints the source-file SHA-256, accepted/rejected counts and a bounded error list.

For LGD hierarchy imports, namespace `sourceRecordId` by entity level (for example `district:629`, `subdistrict:629`, `village:80125`) because numeric native codes may overlap across administrative levels. Namespace `parentSourceRecordId` with the parent level as well (for example `district:86` for a subdistrict, `subdistrict:607` for a village). Preserve the unmodified native code in the source-specific code field and `rawRecord`; do not rewrite or conflate the native LGD code. It stores source-native administrative identity and raw attributes in `birth_place_source_records`, not in the calculation-ready birth-place table. Records remain `pending`; no coordinates are invented and no public search result is created.

A staging apply requires the exact staging URL allowlist, `KARMA_PHAL_ENV=staging`, `--apply --confirm-staging`, and the hard-pinned staging database identity. Do not run it until the dry-run report has been reviewed and staging import has been explicitly approved. Production is not supported.
