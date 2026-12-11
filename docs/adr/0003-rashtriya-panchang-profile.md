# ADR 0003: Separate local-sunrise and Rashtriya Panchang calculation profiles

- Status: Proposed architecture; implementation and customer release blocked on reference verification.
- Date: 2026-12-11
- Scope: Panchang day assignment, sunrise reference, time conventions, and provenance.

## Context

The current `calculatePanchangAtLocalSunrise` implementation is a location-specific research preview. It finds the apparent sunrise for a selected IANA timezone and classifies geocentric Moon-Sun elongation and other limbs at that instant. This is useful for a local-sunrise view, but it is not interchangeable with the official Rashtriya Panchang published by the Positional Astronomy Centre (PAC), Kolkata.

The official Rashtriya Panchang explanation describes a standardized national almanac. It uses the adopted central station at 82°30′ E, 23°11′ N for specified phenomena, while other phenomena use the relevant local meridian. It uses IST; the Panchang day is assigned from the adopted central-station sunrise. Tithi boundaries and limb-ending times are expressed as geocentric instants in IST. Its sunrise convention is apparent upper limb with refraction. The exact rule applicable to each published field must be taken from the relevant edition's explanation and tables rather than generalized from one field to all fields.

## Decision

Maintain distinct, explicitly named profiles. Never silently substitute one for another.

### 1. `local_sunrise_preview`

- Observer: selected verified birth/place reference.
- Civil date and timezone: selected place's IANA timezone.
- Day anchor: apparent local sunrise at that observer.
- At-sunrise classifications: calculated at that local sunrise.
- Tithi and Karana: geocentric apparent Moon-Sun elongation, with transitions represented as UTC instants and formatted in the selected place's timezone.
- Nakshatra and Nitya Yoga: require an explicitly selected, versioned sidereal/ayanamsha convention.
- Release status: research-only until the selected ephemeris and ayanamsha conventions pass the calculation gates.
- UI must say “local sunrise” and must not call this the official Rashtriya Panchang.

### 2. `rashtriya_panchang_pac`

- Authority/reference: a specific named edition of the official PAC Rashtriya Panchang.
- Day anchor: the edition's adopted central-station sunrise and official day-assignment rule.
- Time display: IST, preserving the edition's published precision and rounding.
- Geography: apply the edition's stated central-station or local-meridian rule separately for each phenomenon.
- Limb-ending times: use the edition's geocentric boundary convention and IST representation where specified.
- Sunrise: reproduce the edition's stated apparent upper-limb/refraction convention and its observer/reference coordinates.
- Ayanamsha, planetary ephemeris, precession/nutation, time scales, and rounding: must be identified from the edition's published method and verified against its printed tables. Do not infer a missing convention.
- Release status: unavailable until edition-specific source data and independent tests are approved.

## Required output metadata

Every Panchang result must identify:

- `profileId` and immutable algorithm/version identifier.
- Reference authority and edition, where applicable.
- Observer/reference coordinates and timezone.
- Day-assignment anchor and time convention.
- Ephemeris and ayanamsha identifiers, including “unresolved” where not established.
- Whether each displayed time is a local sunrise time, IST boundary time, or another edition-defined time.
- Release status and limitations.

A consumer must not combine values from the two profiles into one apparently authoritative daily Panchang.

## Verification gates

1. Obtain the relevant official PAC/IMD explanation and edition-specific tables, retaining page/table references, time scale, precision, and rounding.
2. Build golden fixtures for multiple dates and locations, including dates near midnight, timezone/DST changes, and tithi transitions.
3. Compare the PAC profile against the exact official edition, not merely against a second implementation using an assumed convention.
4. Verify the local-sunrise profile independently against a documented ephemeris and the selected location's sunrise convention.
5. Resolve the true/mean ecliptic frame and the edition-specific Lahiri/ayanamsha model before production sidereal classifications. See ADR 0002.
6. Obtain qualified Panchang/Jyotish review of regional and traditional interpretation rules.
7. Keep both profiles disabled for paid/production predictions until all relevant gates pass.

## Explicit non-goals

- This ADR does not certify the current linearized Lahiri approximation.
- It does not claim that every PAC phenomenon is calculated at the central station.
- It does not prescribe a regional Hindu calendar convention.
- It does not authorize enabling feature flags, changing production configuration, or deploying customer calculations.

## References

- IMD/PAC, Rashtriya Panchang explanation: https://packolkata.imd.gov.in/panchang/en/explanation
- IMD, Indian Astronomical Ephemeris: https://mausam.imd.gov.in/responsive/indianAstronomicalEphemeris.php
- Swiss Ephemeris documentation, sidereal modes and Lahiri/IAE discussion: https://www.astro.com/swisseph/swisseph3.htm
- Repository ADR 0002: `docs/adr/0002-lahiri-ayanamsha-definition.md`
