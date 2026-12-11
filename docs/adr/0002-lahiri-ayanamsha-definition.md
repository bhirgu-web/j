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
- Official Rashtriya Panchang 2026–27 preface and calculation explanation: https://packolkata.imd.gov.in/panchang/en/preface
- Official IMD astronomical data request form (PAC Kolkata supply): https://dsp.imdpune.gov.in/data_request_form_astro.php

## Release gate

This ADR selects a proposed default identifier, not a verified calculation implementation. Until the fixtures are reviewed and pass, no output may be labelled "Lahiri verified" and no customer Kundli calculation may be enabled.

## Research clarification — convention must be selected before implementation

The published Swiss Ephemeris documentation describes the post-1985 IAE true ayanamsha values as based on IAU 1976 precession and IAU 1980 nutation, while also recording unresolved questions in IAE publications about the exact precession model and initial value. It notes that IAE's stated "mean ayanamsha" terminology is not consistently aligned with the true values printed in the yearly ephemerides.

The implementation must therefore keep these two distinct goals separate:

1. **IAE-convention reproduction:** reproduce the historical IAE 1985 convention and its documented precession/nutation treatment as closely as the primary IAE references permit. This is the appropriate target when claiming agreement with IAE/Rashtriya Panchang publications.
2. **Modern frame-consistent sidereal coordinates:** define a modern ecliptic-of-date transformation and a compatible ayanamsha in that same frame. This is a separate, explicitly versioned convention; it must not be silently labelled IAE 1985 Lahiri merely because it uses the same reference epoch or anchor value.

Swiss Ephemeris documentation also explains that traditional sidereal conversion and a fully frame-consistent ecliptic-of-date conversion are not identical procedures. Their differences are small for contemporary dates but grow over long intervals. The chosen method must be recorded as part of the calculation settings and golden fixtures.

### Official Rashtriya Panchang convention evidence (2026–27)

The official IMD/PAC Rashtriya Panchang explanation adds important primary-source detail:

- It says the Panchang uses a **variable/increasing ayanamsha** for Nakshatra and Yoga calculations.
- It separately says a **fixed 23°15′** ayanamsha is used for solar-month calculations.
- It describes the adopted fixed origin as a point on the ecliptic associated with the vernal-equinox day of 285 CE, and gives its tropical longitude as 23°15′00″ at 0h on 21 March 1956.
- It states that Tithi, Nakshatra, Yoga and Karana timings are geocentric ending moments expressed in IST, applicable across locations in India.
- Its sunrise/sunset convention includes atmospheric refraction and the Sun's upper limb; the stated horizontal refraction is 31′ and solar semi-diameter is 16′.
- The daily Panchang uses an adopted Central Station at 82°30′ E, 23°11′ N for some items; other items use local meridians. Its four-city tables do not provide a Jaipur-specific sunrise series.

This is valuable official publication evidence and provides a reproducible **Rashtriya Panchang benchmark target**. It must not be silently treated as proof of the proposed `lahiri_iae_1985_true` value: the publication's 23°15′00″ fixed solar-month convention is not the same stated anchor value as 23°15′00.658″, and its variable ayanamsha for Nakshatra/Yoga is a distinct detail. The official explanation does not, by itself, fully specify the historical 1985 true-equinoctial precession/nutation implementation or its TT conversion.

The IMD Data Services Portal lists separate astronomical data products for Ayanamsha, Nirayana planetary longitudes, Tithi, Nakshatra, Yoga, Karana, sunrise/sunset and daily ascendant tables. It says astronomical data is supplied online by PAC Kolkata and that account enrolment is required for procurement. No request has been submitted and no paid data has been obtained.

### Required research gate

- Obtain and archive the relevant primary IAE 1985/1989 and 2019 pages or official PAC clarification. Record page numbers, publication edition, time scale, precession model, nutation model, and whether the tabulated value is mean or true.
- Obtain official PAC/Rashtriya Panchang data for selected modern test dates and, if available, date-specific Ayanamsha and Nirayana longitude values. Keep these benchmarks separate from the IAE 1985 true-Lahiri target until their exact convention is resolved.
- Build independent fixtures at the 21 March 1956 reference epoch, J2000, 2019/2020, multiple dates before 1985, and modern dates.
- Compare the selected implementation against the primary IAE values and a second implementation configured to the same convention. A comparison against a differently configured modern ephemeris is not an apples-to-apples test.
- Explicitly test true/mean equinox handling, nutation inclusion, epoch/time-scale conversion, 0°/360° normalization, and the historical ICRC versus IAE 1985 definitions.
- Do not change the current calculation algorithm identifier or existing golden assertions until the convention decision and replacement fixtures are reviewed.



### Official Rashtriya Panchang day-assignment rules (2026–27)

The official IMD/PAC explanation page gives additional rules that must be reflected in our implementation boundaries:

- Its adopted Central Station is at 82°30′ E, 23°11′ N. Some phenomena are calculated for this station; other matters use local meridians.
- The daily Panchang day is sunrise-based at the adopted Central Station. Tithis etc. that start after that sunrise and end before the next sunrise are shown under that day. Events extending beyond midnight can be displayed as 24h, 25h, etc.
- Tithi uses 12° Moon gain on the Sun; Karana uses each 6° half-tithi. Nakshatra uses 13°20′ Nirayana segments; Yoga uses the sum of Nirayana Sun and Moon longitudes in 13°20′ segments.
- Tithi, Nakshatra, Yoga and Karana times are geocentric ending moments in IST and require no location correction according to the publication.
- Sunrise/sunset and moonrise/moonset refer to the apparent upper limb. Sunrise/sunset include refraction; the stated horizontal refraction is 31′ and solar semi-diameter is 16′.
- Nakshatra and Yoga use a variable/increasing ayanamsha, whose value is printed for the first day of each month. Solar-month calculations use a separate fixed 23°15′ ayanamsha.
- The fixed origin is associated with the vernal-equinox point of 285 CE and is assigned tropical longitude 23°15′00″ at 0h on 21 March 1956.
- The Panchang says its calculations use Sun, Moon and planet positions from the Indian Astronomical Ephemeris after applying the latest available corrections.

This reveals a material distinction in the current code: `calculatePanchangAtLocalSunrise` computes sunrise at the user's local coordinates and classifies Tithi at that local sunrise. That is a separately named local-sunrise preview, **not** an exact reproduction of Rashtriya Panchang's adopted-Central-Station day assignment. A Rashtriya profile must use the Central Station sunrise to assign the publication's calendar day, while retaining geocentric event-ending times in IST. Local sunrise may be displayed separately for local observance or a separately defined regional convention. Do not silently change the current algorithm or relabel it as Rashtriya Panchang.

The official publication's four-city daily sunrise tables do not provide a Jaipur-specific sunrise series. A Jaipur-local profile therefore needs a separately validated local-station calculation and an accurate convention label.

### Separate benchmark fixtures required

Build three independent datasets and do not compare them as if they share one day-boundary rule:

1. Official Rashtriya Panchang: Central Station sunrise/day assignment plus geocentric event-ending times in IST.
2. Local/Jaipur sunrise preview: local station sunrise and explicitly selected local observance rule.
3. Other regional/traditional profiles: separately documented sunrise, month-start and ayanamsha conventions.

The official IMD Data Services Portal lists Nirayana planetary longitudes, Tithi, Nakshatra, Yoga, Karana, Ayanamsha, sunrise/sunset and daily ascendant tables. It says account enrolment is required for procurement and astronomical data is supplied online by PAC Kolkata. No request has been submitted and no paid data has been obtained.

### Current implementation status

The current `lahiri-linearized-mean-j2000-tt-v2` implementation is a research approximation. Its tests show agreement with selected published mean reference values, but that does not make it an implementation of `lahiri_iae_1985_true` or a verified reproduction of Rashtriya Panchang 2026–27. It must remain research-only and must not be relabelled as verified Lahiri or used for customer-facing calculations.
