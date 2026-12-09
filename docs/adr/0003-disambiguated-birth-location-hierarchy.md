# ADR 0003: Disambiguated birth-location hierarchy

- Status: Approved for implementation.
- Date: 2026-12-07
- Scope: Birth-place selection used by Kundli and other location-dependent calculations.

## Decision

A city, town or village name is never a unique location identifier. Every selectable result must show and persist its full administrative identity:

1. Village / town / city / locality name and locality type.
2. Country-specific second-level administrative area: tehsil / taluka / sub-district in India, or the actual equivalent level where applicable. This level is optional only where the country's official hierarchy has no corresponding level.
3. District (or equivalent administrative area).
4. State / province / region.
5. Country and ISO 3166-1 alpha-2 country code.
6. Latitude, longitude and elevation.
7. IANA timezone.
8. Provider/source name and stable source place ID.
9. Full administrative hierarchy with level names and, where available, codes.

For India, locality, tehsil/sub-district, district and state are mandatory. For other countries, the equivalent administrative levels must be represented explicitly; do not invent an Indian-style tehsil where the country's hierarchy differs.

## Search and selection behavior

- Search may begin with a partial locality name, but the result list must render the complete hierarchy before selection.
- Duplicate locality names must remain separate results when their administrative parents or coordinates differ.
- The selected canonical place ID, not the typed query, is the source of coordinates and timezone.
- Do not silently choose the first match or geocode an ambiguous bare name.
- Manual coordinates are a separate, clearly labelled path and must retain provenance; they are not presented as a verified named locality.
- Store the administrative hierarchy and provider identity with the selected location. Preserve historical labels if administrative boundaries/names later change.
- Do not expose a result as verified until its source and hierarchy have been checked.

## Implementation and release gates

- API validation requires locality, district/equivalent, state/province/region, country, coordinates, timezone, provider ID and full hierarchy. India additionally requires a tehsil/sub-district; international records must use the actual administrative levels and must not fabricate a subdistrict.
- Database catalog stores source identity, hierarchy, coordinates, timezone and verification state.
- The API now exposes `GET /api/v1/locations/birth/search?q=...` and `GET /api/v1/locations/birth/:id`. These are read-only catalog endpoints and return only records already marked verified; each result includes the full hierarchy and canonical database ID. Search never auto-selects a result.
- The current search API is not a geocoder and does not ingest new places. Until a contracted provider and reviewed dataset are configured, an empty result is expected for places not yet in the verified catalog.
- A production geocoder/provider integration, result ranking, authoritative Indian administrative boundary dataset, source-ingestion and verification workflow, and full user-facing search UI remain separate follow-up work.
- Public catalog endpoints expose only verified geographic reference data, not personal birth details. Add edge/API rate limiting before broad public traffic.
- No production migration or deployment is implied by adding this migration to source control.
- Independent verification records explicit reviewer attestations for source identity, administrative hierarchy, coordinates and IANA timezone, alongside review notes. These attestations are human review evidence, not an automated point-in-polygon or timezone-boundary computation.
- Until authoritative country boundary/gazetteer data and a timezone polygon dataset are integrated and tested, coordinate-to-locality and coordinate-to-timezone consistency must not be described as machine-verified. Keep the catalog restricted to independently reviewed records and keep Kundli calculations marked research-only.

- Location identity must be selected and validated before resolving the local birth time to UTC and before any Kundli calculation.
