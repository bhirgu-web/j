# ADR 0001: Astronomical calculation core for Kundli

- Status: Proposed for implementation; not production-enabled.
- Date: 2026-12-07
- Scope: Shared astronomical primitives for Vedic and other supported astrology-system adapters.

## Decision

Evaluate Astronomy Engine (MIT-licensed JavaScript/TypeScript library) as the first astronomical position provider. It documents geocentric vectors and ecliptic longitude for the Sun, Moon and planets, and publishes an accuracy target of approximately one arcminute against NOVAS/JPL Horizons references.

This library is an astronomy primitive only. It is not itself a Jyotish/Kundli engine and must not be presented as one.

## Required platform-owned layers

1. Birth-time normalization: retain the entered civil time, IANA timezone, resolved UTC instant, timezone database/version and whether the time was user-confirmed. Reject invalid or ambiguous/nonexistent local times unless the user resolves them.
2. Place resolution: store latitude, longitude, elevation, canonical place label and geocoder/source. Never infer coordinates from a city name without recording the selected place.
3. Astronomical frame: record geocentric/topocentric choice, apparent/true position choice, epoch and calculation timestamp.
4. Sidereal conversion: implement and independently test Lahiri/Chitrapaksha ayanamsha first; keep ayanamsha selectable/versioned rather than hard-coded.
5. Jyotish layer: separately implement Lagna, Rashi, Nakshatra/pada, tithi, graha longitude, retrograde state, house/bhava model, aspects and dasha rules. Every result must record the rule-set/version.
6. System adapters: Bhrigu-based, Vedic, Lal Kitab, KP, Jaimini, Nadi and other systems consume shared astronomical primitives but apply their own separately versioned rules. Do not imply that every named tradition has one universally agreed algorithm.
7. Boundary handling: expose uncertainty/rounding and warn when birth-time uncertainty can change Lagna, house cusp, Nakshatra or pada.

## Verification gate before enabling any customer-facing calculation

- Add golden fixtures with source, version, coordinates, UTC instant, ayanamsha, expected values and accepted tolerances.
- Cross-check planetary longitudes against independent ephemeris references (including JPL Horizons/NOVAS where suitable).
- Cross-check timezone conversions, DST historical transitions, leap dates and pre-1970 dates.
- Cross-check Lagna and houses against independently reviewed Jyotish references for multiple latitudes and hemispheres.
- Test exact sign/nakshatra/pada/house boundaries and retrograde station cases.
- Do not enable a system or label its output verified until all fixtures pass review.

## Privacy and safety

Birth date, time and place are personal data. Persist only encrypted birth details, restrict access by role and record access to another person's Kundli. Never put plaintext birth details in logs, analytics or error messages.

## Licensing

Review and retain the selected library's MIT license and notices in the distribution. Reassess if the implementation changes to a different ephemeris provider or includes external ephemeris data files.

## Consequences

The project gets a reusable, testable astronomy foundation without mixing astronomical calculations with interpretive traditions. Accuracy, time/place normalization, sidereal conversion and each Jyotish rule-set remain explicit release gates. No production Kundli result is promised by this ADR.
