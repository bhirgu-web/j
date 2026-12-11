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

## Research gate update: IAE model ambiguity (2026-12-11)

The available official and technical references do not yet define a complete, unambiguous executable specification for `lahiri_iae_1985_true`.

### What is established

- The IAE 1989 footnote revises the initial value to 23°15′00.658″ and says it is used for mean ayanamsha from 1985 onward.
- IAE 1989, p. 525, states that Newcomb general precession was discontinued from 1985 and replaced by the IAU 1976/Lieske model.
- IAE 2019, p. 445, discusses the IAU 1976 precession rate and the IAU 2000A precession-nutation model, but the cited passage does not identify which model is actually used for the published ayanamsha values.
- The Swiss Ephemeris documentation reports that its author contacted PAC Kolkata in May 2020 and received a reply on 29 June 2020. PAC's L.M. Jyoti confirmed the correctness of the author's findings, but the two model-selection questions were not answered in detail.

### What remains unresolved

1. Which precession model is used in the relevant IAE editions after the 1985 change: IAU 1976/Lieske or IAU 2000A?
2. Which exact initial epoch/value and interpretation is used in each edition, including the 23°15′00″ to 23°15′00.658″ revision?
3. How are mean and true equinox, nutation, ecliptic/equinox frame, TT/ET/UT arguments, and conversion to published apparent planetary longitudes combined in each edition?
4. Are the published tables generated with a simplified historical algorithm whose rounded results differ from a modern full-precision implementation?

The Swiss Ephemeris author's conclusion that the 1985 value is effectively true ayanamsha is useful technical analysis, not a substitute for a complete official PAC algorithm specification. The IAE's phrase "mean ayanamsha" and the reported published true values must not be collapsed into an assumed formula.

### Implementation decision

- Do not implement or rename the current linearized model as `lahiri_iae_1985_true`.
- Do not select IAU 1976 or IAU 2000A by guesswork.
- Keep the existing linearized model research-only and explicitly versioned.
- Request or obtain the relevant IAE 1985/1989/2019 pages and PAC clarification before choosing a production-compatible algorithm.
- Build edition-specific fixtures from published IAE values, including the 1956 reference epoch, J2000, pre-1985 and post-1985 dates. Record the edition, page/table, time scale, rounding precision and whether each value is mean or true.
- Validate against an independent implementation only after its conventions are aligned to the same edition. Agreement between two implementations using the same guessed convention is not independent certification.

### Additional references

- IMD, The Indian Astronomical Ephemeris: https://mausam.imd.gov.in/responsive/indianAstronomicalEphemeris.php
- Swiss Ephemeris, Appendix E, comparison with IAE and reported PAC correspondence: https://www.astro.com/swisseph/swisseph3.htm
- A. K. Bhatnagar, "Effect of the New Equinox Definition on the Zero-Point of Longitude of the Indian Calendar", IAU Symposium 141 (1990): https://doi.org/10.1017/S0074180900086745
- IMD/PAC Rashtriya Panchang explanation, distinguishing variable ayanamsha from the fixed 23°15′ solar-month convention: https://packolkata.imd.gov.in/panchang/en/explanation

