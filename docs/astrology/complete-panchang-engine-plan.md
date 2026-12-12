# Complete Panchang engine — Phase 1A implementation plan

Status: implementation specification; not customer-enabled.

## Scope

The existing code contains research-only local-sunrise primitives for Tithi, Karana, Yoga and Nakshatra. This is not yet a complete Panchang service.

## Required daily Panchang output

- Tithi: paksha, ordinal/name, start/end, transition instant and sunrise assignment.
- Vara: weekday under the selected local civil-date convention.
- Nakshatra: name, pada, start/end and transition instant.
- Nitya Yoga: name, start/end and transition instant.
- Karana: name, half-tithi ordinal, start/end and transition instant.
- Sunrise/sunset, moonrise/moonset with location and timezone.
- Lunar month, paksha, samvatsara and other calendar labels only where the selected profile defines them.
- Rahu Kalam, Yamaganda, Gulika and Choghadiya with documented day/night segmentation.
- Vrat, festival and observance results with region, rule-set, source and confidence/provenance.
- Muhurta outputs only after a documented rule-set and practitioner approval.

## Two non-interchangeable profiles

### Local location Panchang
Uses the selected verified place, coordinates, elevation where supported, IANA timezone and local sunrise convention.

### Rashtriya Panchang profile
Uses the specified Central Station and the official Rashtriya Panchang conventions for daily assignment and timing. It must not be derived by relabelling the local-sunrise profile.

Every result must expose profile ID/version, calculation instant, location/station, timezone, ayanamsha, ephemeris provider/version and source provenance.

## Existing research implementation

Current modules:
- `panchang-classifiers.ts`: Tithi, Karana and Nitya Yoga classification.
- `panchang-sunrise.ts`: local sunrise preview and sunrise classification.
- `panchang-tithi-boundaries.ts`: Tithi boundary search.
- `local-sunrise.ts`: local sunrise calculation.

These currently rely on a preliminary linearized mean Lahiri algorithm and carry research-only limitations. Do not enable them as verified customer Panchang output.

## Validation requirements

1. Boundary tests immediately before, at and after every Tithi, Nakshatra, Yoga and Karana transition.
2. Independent dated fixtures from official/authoritative Panchang sources and a second ephemeris implementation.
3. Multiple Indian locations, dates, latitudes, timezones and DST edge cases.
4. Explicit treatment of local sunrise, high latitude/no sunrise, polar edge cases and civil-date transitions.
5. Separate festival/vrat rule tests by region and tradition; never infer a universal date from one city profile.
6. Compare official daily Panchang assignments against the dedicated Rashtriya profile.
7. Document tolerances, rounding and time display rules.

## Delivery sequence

1. Finalize profile and ayanamsha dependencies.
2. Complete astronomical transition-time engine.
3. Implement daily Panchang profiles.
4. Add month, festival, vrat and muhurta rule engines as separately versioned modules.
5. Add customer calendar, daily detail, print and PDF.
6. Complete source-based regression and practitioner acceptance.

No payment, production feature activation, database writes or deployment is part of this workstream.
