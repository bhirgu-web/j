# Rajasthan LGD inhabited-village preflight

This is a read-only source validation step. It does not connect to PostgreSQL, create birth-place candidates, or change calculation readiness.

## Input

Use the existing Rajasthan archive's `lgd_villages_rajasthan_inhabited_builder_input.csv` file. It contains the inhabited-village builder input with LGD village, subdistrict, district, state and status columns.

## Run

From the repository root:

```sh
pnpm --filter @karma-phal/api catalogue:preflight-rajasthan -- --lgd ./lgd_villages_rajasthan_inhabited_builder_input.csv
```

The report includes total rows, inhabited rows, status counts, unique village codes, district and subdistrict counts, state identity, and rows without optional local-language names.

The preflight rejects missing required fields, duplicate village codes, non-Rajasthan rows, and conflicting district/subdistrict hierarchy mappings.

## Important boundary

A successful LGD preflight validates administrative source data only. It does not prove locality coordinates, elevation, timezone, or GeoNames identity. Candidate generation still requires a separately sourced GeoNames India extract and a reviewed LGD-to-GeoNames crosswalk with evidence URL, reviewer identity and review timestamp. Candidate output remains pending and must pass independent review before it can enter the verified customer place catalogue.

## Prepare a manual crosswalk review sheet

After the inhabited-village preflight passes, generate a review worksheet:

```sh
pnpm --filter @karma-phal/api catalogue:crosswalk-template -- --lgd ./lgd_villages_rajasthan_inhabited_builder_input.csv --out ./rajasthan_village_crosswalk_review.csv
```

The worksheet contains one row per inhabited LGD village. LGD village identity and hierarchy are supplied as context, but `geoname_id`, `reviewed_subdistrict_code`, `review_reference`, `reviewer_id`, and `reviewed_at` are intentionally blank. A human reviewer must independently identify the matching GeoNames place, confirm its subdistrict, provide evidence, and record reviewer identity and timestamp. The generator performs no fuzzy matching and creates no candidate records. Do not fill review fields by guessing or bulk-copying values.

The resulting CSV can be supplied as the `--crosswalk` input to the candidate builder only after each row has been genuinely reviewed. Candidate output remains pending.
