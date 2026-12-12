# India birth-place candidate builder (file-only)

This tool creates a **pending candidate JSONL file** from manually downloaded
source extracts. It does not connect to Postgres, call an API, create records,
or mark a place verified.

## Inputs

1. LGD village CSV normalized to these exact columns:
   `village_code,village_name,subdistrict_code,subdistrict_name,district_code,district_name,state_code,state_name`
2. GeoNames India `IN.txt` tab-separated dump.
3. A human-reviewed crosswalk CSV with exact columns:
   `geoname_id,village_code,reviewed_subdistrict_code,locality_type,review_reference,reviewer_id,reviewed_at`

This first pilot deliberately accepts only `locality_type=village` mapped to an LGD village code. City/town/subdistrict candidates need a separate LGD hierarchy crosswalk and are rejected here rather than attached to a rural village by guesswork. The crosswalk also requires an HTTPS evidence reference, reviewer identifier and ISO-8601 review timestamp. This records who reviewed the mapping; it is not the later independent geographic verification. The crosswalk is deliberately explicit: GeoNames administrative codes do not
provide the required LGD subdistrict identity. No fuzzy matching or district
centroid fallback is performed. The review reference must identify the
independent evidence used to associate the GeoNames feature with the LGD unit.

## Run

```sh
pnpm --filter @karma-phal/api catalogue:build-india-candidates -- \
  --lgd ./sources/lgd-villages.csv \
  --geonames ./sources/IN.txt \
  --crosswalk ./sources/reviewed-crosswalk.csv \
  --out ./artifacts/india-birth-place-candidates.jsonl
```

The command also writes `<out>.rejected.json` with a reason for each rejected
crosswalk row. Review both outputs before any separate import proposal.

## Provenance and licensing

- LGD administrative codes and hierarchy: Ministry of Panchayati Raj,
  https://lgdirectory.gov.in/ (retain source download date and file checksum).
- GeoNames coordinates and feature names: https://www.geonames.org/ ,
  CC BY 4.0; attribution required. Keep the GeoNames ID and evidence URL.
- The database migration `0062_birth_place_geonames_source_provider.sql` adds `geonames` as an allowed source provider only.
  It does not insert candidate data.
- Candidate output always carries `verificationStatus: pending`. Missing elevation is omitted rather than fabricated as sea-level `0`. A different
  authorized reviewer must independently verify source identity, hierarchy,
  coordinates and timezone before customer search can return a record.

Do not put downloaded source extracts or generated candidate files in Git.
