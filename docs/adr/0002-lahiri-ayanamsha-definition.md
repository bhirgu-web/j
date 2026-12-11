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
- Do not enable customer calculations until the results pass independent fixtures against published Indian Astronomical Ephemeris values and a second implementation.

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
- Official India Meteorological Department / Positional Astronomy Centre description of the Indian Astronomical Ephemeris: https://mausam.imd.gov.in/imd_latest/contents/indian_astronomical_ephemeris.php

## Release gate

This ADR selects a proposed default identifier, not a verified calculation implementation. Until the fixtures are reviewed and pass, no output may be labelled "Lahiri verified" and no customer Kundli calculation may be enabled.

## Research clarification — convention must be selected before implementation

The published Swiss Ephemeris documentation describes the post-1985 IAE true ayanamsha values as based on IAU 1976 precession and IAU 1980 nutation, while also recording unresolved questions in IAE publications about the exact precession model and initial value. It notes that IAE's stated "mean ayanamsha" terminology is not consistently aligned with the true values printed in the yearly ephemerides.

The implementation must therefore keep these two distinct goals separate:

1. **IAE-convention reproduction:** reproduce the historical IAE 1985 convention and its documented precession/nutation treatment as closely as the primary IAE references permit. This is the appropriate target when claiming agreement with IAE/Rashtriya Panchang publications.
2. **Modern frame-consistent sidereal coordinates:** define a modern ecliptic-of-date transformation and a compatible ayanamsha in that same frame. This is a separate, explicitly versioned convention; it must not be silently labelled IAE 1985 Lahiri merely because it uses the same reference epoch or anchor value.

Swiss Ephemeris documentation also explains that traditional sidereal conversion and a fully frame-consistent ecliptic-of-date conversion are not identical procedures. Their differences are small for contemporary dates but grow over long intervals. The chosen method must be recorded as part of the calculation settings and golden fixtures.

### Official IAE source availability and limits

The Government of India's India Meteorological Department identifies the Indian Astronomical Ephemeris as an annual publication of the Positional Astronomy Centre, Kolkata, intended for observational astronomers and users including Panchang makers. The official description says the publication includes time, Sun/Moon/planet data, stars, sunrise/sunset and moonrise/moonset tables, eclipses, astronomical phenomena, and an Indian Calendar section. It states that the standard reference-system epoch is J2000.5 and the ephemeris argument is Terrestrial Time.

This official catalogue description establishes the authoritative publication and its broad astronomical framework; it does **not**, by itself, resolve the specific IAE 1985 Lahiri initial-value/precession-model ambiguity. The linked IAE 2019 archive is a ZIP and was not independently parsed in this research pass. Do not infer the ayanamsha formula from the catalogue metadata.

### Required research gate

- Obtain and archive the relevant primary IAE 1985/1989 and 2019 pages or official PAC clarification. Record page numbers, publication edition, time scale, precession model, nutation model, and whether the tabulated value is mean or true.
- Build independent fixtures at the 21 March 1956 reference epoch, J2000, 2019/2020, multiple dates before 1985, and modern dates.
- Compare the selected implementation against the primary IAE values and a second implementation configured to the same convention. A comparison against a differently configured modern ephemeris is not an apples-to-apples test.
- Explicitly test true/mean equinox handling, nutation inclusion, epoch/time-scale conversion, 0°/360° normalization, and the historical ICRC versus IAE 1985 definitions.
- Do not change the current calculation algorithm identifier or existing golden assertions until the convention decision and replacement fixtures are reviewed.

### Current implementation status

The current `lahiri-linearized-mean-j2000-tt-v2` implementation is a research approximation. Its tests show agreement with selected published mean reference values, but that does not make it an implementation of `lahiri_iae_1985_true`. It must remain research-only and must not be relabelled as verified Lahiri or used for customer-facing calculations.
