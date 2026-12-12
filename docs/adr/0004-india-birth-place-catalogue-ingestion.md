# ADR 0004: India birth-place catalogue ingestion and verification

## Status
Proposed; implementation and data import are not authorized by this document.

## Context
Customer Kundli place search reads only `birth_place_references` rows with
`verification_status = 'verified'`. The catalogue table requires a locality,
subdistrict, district, state, country, WGS84 coordinates, elevation, IANA time
zone, source identity, and an administrative hierarchy. A newly migrated empty
table therefore returns no customer-selectable places.

## Source strategy
Use a two-source join rather than treating either source as a complete truth:

1. **Local Government Directory (LGD)** is the authoritative administrative
   crosswalk for Indian state, district, sub-district and village identities
   and codes. Preserve LGD codes and source release date.
2. **GeoNames India extract** supplies populated-place names, alternate names,
   feature type, coordinates and a place identifier. Preserve the GeoNames ID
   and CC BY 4.0 attribution. Its data is provided as-is and must not be
   represented as government-verified.

LGD establishes administrative identity; GeoNames supplies candidate
geospatial points. Match candidates only when names and hierarchy are
unambiguous. Do not fabricate a tehsil/subdistrict from a district name.

## Candidate ingestion rules
- Import into a staging/candidate dataset or submit records as `pending`.
- Never import candidates directly as `verified`.
- Preserve raw source identifiers, source release/version, source URL and
  attribution metadata for every candidate.
- Require a defensible mapping from locality to LGD subdistrict and district.
  Ambiguous or missing mappings remain unresolved and are not customer
  selectable.
- Validate WGS84 latitude/longitude bounds and verify IANA timezone against
  the coordinate/timezone boundary dataset. Flag boundary-near points.
- Keep population centres distinct from administrative villages; do not infer
  a village centroid from a district centroid.
- Independent reviewer must attest source identity, hierarchy, coordinates
  and timezone. Submitter cannot approve their own candidate.
- Customer search continues to return only `verified` rows.

## Runtime behavior
- Search should display the complete locality → subdistrict → district → state
  hierarchy so similarly named places are distinguishable.
- If no verified result exists, explain that the location is not yet in the
  verified directory; do not silently geocode arbitrary user text into a
  calculation location.
- A future reviewed location submission workflow may create a pending record,
  but it must not enable calculation until independent verification.

## Attribution
GeoNames data is licensed under CC BY 4.0; include visible attribution in the
product's location-source information and retain attribution in exported
catalogue metadata. LGD source and release metadata must also be retained.

## Rollout gates
1. Obtain and checksum source extracts.
2. Build deterministic LGD ↔ GeoNames crosswalk with match-quality report.
3. Review unmatched, ambiguous, boundary-near and timezone-conflict records.
4. Load candidates in a non-production staging import.
5. Independently verify a pilot sample across states and locality types.
6. Confirm Jaipur, Delhi, Varanasi, state/district/subdistrict and rural-village
   test cases in customer search.
7. Only then consider a separately approved production catalogue import.

## Non-goals
This ADR does not authorize production database writes, auto-verification,
changing calculation feature flags, enabling paid reports, or merging/deploying
a catalogue importer.
