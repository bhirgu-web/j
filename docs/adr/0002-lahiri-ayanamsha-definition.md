# ADR 0002: Explicit Lahiri/Chitrapaksha ayanamsha definition

- Status: Proposed default; implementation is blocked on independent fixture verification.
- Date: 2026-12-07
- Scope: Sidereal longitude conversion for astrology-system adapters that explicitly select this ayanamsha.

## Decision

Do not implement an unnamed generic "Lahiri" formula. The name has multiple historically published definitions.

The proposed default identifier is `lahiri_iae_1985_true`, representing the revised definition used by the Indian Astronomical Ephemeris from 1985:

- Reference epoch: 21 March 1956, 00:00 TDT/TT.
- Reference ayanamsha: 23°15′00.658″.
- The reference is tied to the true equinox of date; nutation/frame consistency must be handled explicitly.
- Sidereal longitude is derived as tropical longitude minus the selected ayanamsha, normalized to [0°, 360°).

Keep at least these historically distinct definitions separate and never silently substitute one for another:

1. `lahiri_iae_1985_true`: revised IAE definition, 23°15′00.658″ at the reference epoch.
2. `lahiri_icrc_pre1985`: earlier ICRC definition, 23°15′00.0″ at the same reference epoch.
3. `lahiri_1972_285`: Lahiri's later published vernal-equinox definition, with zero point at the mean vernal equinox epoch in 285 CE.

The selected code and version must be stored in every calculation run. The Admin configuration may expose a versioned choice; customer-facing calculations must clearly identify the chosen definition.

## Implementation constraints

- Astronomy Engine's tropical positions are true ecliptic-of-date values. Ayanamsha must be computed in a compatible frame; do not subtract a mean-only offset from an apparent true longitude without applying the required nutation/frame correction.
- Do not use a simple fixed annual-rate approximation as the production algorithm.
- Implement the published precession polynomial and nutation treatment only after the exact epoch/time-scale conventions are documented and tested.
- Keep all source/epoch constants and algorithm versions explicit in code.
- Do not enable customer calculations until the results pass independent fixtures against published Indian Astronomical Ephemeris values and a second implementation/reference.

## Required fixtures

- Reference epoch itself, including the specified time scale.
- 1 January 2000 and several modern dates with published reference values.
- Dates before and after the reference epoch.
- Boundary tests around 0° Aries and 360° wrap.
- Tests proving that the IAE 1985, pre-1985 ICRC and 1972/285 definitions do not collapse into one implementation.
- True-vs-mean frame and nutation consistency tests.

## References

- Swiss Ephemeris documentation, section on the Spica/Citra tradition and Lahiri ayanamsha: https://www.astro.com/swisseph/swisseph.htm
- Swiss Ephemeris PDF, historical ICRC definition and 1985 revision: https://www.astro.com/swisseph-download/doc/swisseph.pdf
- Swiss Ephemeris documentation, sidereal position conversion and precession formula discussion: https://www.astro.com/swisseph/swisseph.pdf

## Release gate

This ADR selects a proposed default identifier, not a verified calculation implementation. Until the fixtures are reviewed and pass, no output may be labelled "Lahiri verified" and no customer Kundli calculation may be enabled.
