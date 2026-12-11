# Kundli calculation core — research milestone

Status: first integrated calculation prototype; research-only and not customer-enabled.

## Included

- Geocentric tropical Sun, Moon, Mercury, Venus, Mars, Jupiter and Saturn positions through the existing Astronomy Engine adapter.
- A versioned, linearized **mean** Lahiri/Chitrapaksha reference offset anchored at J2000 and evaluated in Terrestrial Time (TT). The implementation uses Astronomy Engine's UTC-to-TT conversion. It is not the true, nutation-inclusive Lahiri ayanamsha.
- Sidereal Rashi, Nakshatra and Pada classification.
- Mean Rahu/Ketu from a standard polynomial approximation for the ascending lunar node.
- Tropical ascendant from Greenwich apparent sidereal time, selected longitude, geodetic latitude and true obliquity; converted to sidereal.
- Explicit whole-sign house assignment and Moon-Sun elongation-based tithi.

## Important limitations

This milestone is a research preview, not a verified or customer-facing Kundli engine. The linearized mean ayanamsha is a preliminary approximation, not the true, nutation-inclusive Lahiri value. Swiss Ephemeris documentation records a J2000 mean Lahiri anchor of 23°51′25.5324″ and IAE 2019 comparison values for 2019/2020; tests now check these dated values within 0.15 arcsecond. This validates only the linearized mean-ayanamsha layer, not the full Kundli. Mean nodes are used. Whole-sign houses are the only implemented house model. Vimshottari Dasha calculators and local sunrise/Panchang primitives were added as separate research-only modules in later work; they are not part of this core Kundli calculation function. Aspects, divisional charts, and tradition-specific interpretations remain out of scope.

Before any customer release, expand independently sourced dated golden fixtures for planetary longitudes, ayanamsha, Lagna, sign/nakshatra/pada boundaries, tithi, sunrise, karana, yoga and node positions. Existing Moshier comparisons and classifier boundary tests are sanity/regression coverage, not high-precision certification or full traditional Panchang validation. Compare against independent ephemerides and reviewed Jyotish references across dates, latitudes, longitudes and time zones. Record tolerances and source/version metadata. Do not silently change calculation settings.

Birth-time and place verification remain prerequisites. The calculation must only receive a UTC instant and coordinates resolved from the server's verified birth-place record; never trust client-supplied verification status or coordinates.


## Reference material and current validation scope

- Swiss Ephemeris 2.10 documentation, sidereal modes and Lahiri/IAE discussion: https://www.astro.com/swisseph/swisseph.htm
- Swiss Ephemeris programming interface, sidereal mode functions: https://www.astro.com/swisseph/swephprg.2.10.pdf
- Astronomy Engine AstroTime documentation (UT and TT): https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md


## Planetary reference-comparison protocol

The adapter labels its output as geocentric tropical longitude in the Astronomy Engine true ecliptic of date (ECT) frame. The Sun routine and planetary GeoVector path apply apparent-position corrections; the lunar EclipticGeoMoon routine is a separate lunar theory and does not expose the same aberration option. The provider reports this difference explicitly rather than pretending every body's correction pipeline is identical. A provider metadata regression test checks the declared frame, version and per-body aberration flag; this is a contract test, not an accuracy test.

Do not copy raw JPL Horizons values into fixtures until the Horizons query is configured for the same observer center, apparent/true convention, time scale and ecliptic/equinox definition. Swiss Ephemeris documents that its default output is apparent geocentric ecliptic position relative to the true equinox of date, while Horizons uses a different precession/nutation convention for apparent positions; the documented small frame offset is not an engine error. For an apples-to-apples comparison, choose and record one explicit target convention first, then preserve the complete query parameters and source/version with every fixture.

Reference notes:
- Astronomy Engine documents GeoVector as geocentric, light-time corrected, with optional aberration; SunPosition as apparent true ecliptic-of-date; EclipticGeoMoon as a distinct geocentric lunar algorithm: https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md
- Swiss Ephemeris documents apparent vs true positions, reference ecliptic conventions, and its flags for TRUEPOS, NONUT, NOABERR and J2000: https://www.astro.com/swisseph/swephprg.htm

The unit tests include three dated mean-Lahiri checks (J2000, 2019 and 2020). The 2019/2020 values are transcribed from the Swiss Ephemeris documentation's IAE 2019 comparison. These are not planetary-position, ascendant, node, tithi, or complete-chart golden fixtures. Those remain required before any customer-facing release.


## Initial independent planetary position fixtures

A first broad cross-engine check now records geocentric apparent tropical longitude and latitude for Sun through Saturn at three UTC instants (1990-05-20, J2000, and 2024-04-08). Values were generated with Swiss Ephemeris 2.10.03 `calc_ut`; the returned flag was `4` (`SEFLG_MOSEPH`), confirming that the installed binding used the built-in Moshier fallback rather than Swiss ephemeris data files. The tests compare the Astronomy Engine adapter against these values with a 0.01° envelope for the classical planets and 0.03° for the Moon.

These envelopes are deliberately coarse cross-engine sanity bounds (36 arcseconds and 108 arcseconds respectively). They can catch major date, center, coordinate, or algorithm regressions; they do not establish sub-arcsecond accuracy, validate the Moshier implementation itself, or replace high-precision Swiss/JPL ephemeris verification. Swiss Ephemeris documents that default calculations are apparent geocentric ecliptic positions relative to the true equinox of date, and that it falls back to Moshier when the Swiss ephemeris files are unavailable. Astronomy Engine documents its ecliptic-of-date coordinates and distinct lunar calculation method.

Reference documentation:
- Swiss Ephemeris planetary position flags and fallback behavior: https://www.astro.com/swisseph/swephprg.htm
- Astronomy Engine API and ecliptic coordinates: https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md

The exact source version, calculation function, UTC instants, returned ephemeris flag, coordinate convention, and tolerances are preserved here so these fixtures can be reproduced. A later milestone must add an explicitly configured high-precision Swiss Ephemeris or JPL reference set and report per-body angular error distributions.


## Independent Lagna / Ascendant reference fixtures

The tropical Ascendant now has a five-case cross-engine regression set generated with Swiss Ephemeris 2.10.03 `houses_ex` using UT, east-positive geographic longitude, and the Placidus call convention. The fixtures span Jaipur (26.9124° N), the equator/Greenwich, Sydney (southern hemisphere), 60° N, and São Paulo (southern hemisphere and west longitude), across 1985–2024.

Only the Ascendant angle is compared; Placidus house cusps are not used by this prototype, whose explicit house assignment remains whole-sign. The maximum allowed angular difference is 0.01° (36 arcseconds). This is a broad independent sanity envelope intended to detect sign/orientation, longitude-sign, date/time, and latitude handling regressions. It is not a sub-arcsecond accuracy claim and does not validate birth-time accuracy, UT1 corrections, polar-region behavior, or all latitudes.

Astronomy Engine documents `SiderealTime` as Greenwich Apparent Sidereal Time (GAST), and its obliquity routine supplies true obliquity. Swiss Ephemeris is used here as an independent Ascendant reference. The exact UTC instants, coordinates, reference outputs, library version, and tolerance are preserved in the test fixtures. Further work should add additional dates and high-latitude boundary/error handling before any customer release.

Reference documentation:
- Astronomy Engine JavaScript API, `SiderealTime` (GAST): https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md
- Swiss Ephemeris programming interface and house calculation functions: https://www.astro.com/swisseph/swephprg.htm


## Rashi / Nakshatra / Pada boundary regression coverage

The sidereal coordinate classifier is now a named, directly testable calculation unit. Regression coverage checks all 12 Rashi starts and all 108 equal Pada segments (27 Nakshatras × 4 Padas), including exact boundary values and values immediately before/after each boundary, plus 0°/360° wraparound and rejection of non-finite inputs. A separate invariant test checks that the generated mean Rahu and Ketu are exactly 180° apart and occupy opposite whole-sign houses.

These are deterministic classification and internal-consistency tests, not proof of Jyotish convention correctness. The mean-node polynomial now also has a separate, coarse five-date comparison against Swiss Ephemeris Moshier references (see below); high-precision node validation and reviewed tradition-specific boundary references remain outstanding. The node output remains explicitly mean-node and research-only.


## Independent mean lunar node comparison

The mean-node polynomial now has five dated cross-model fixtures against Swiss Ephemeris 2.10.03 `calc_ut` with `SE_MEAN_NODE` and `SEFLG_MOSEPH` (returned flag 4). Dates cover 1985, 1990, J2000, 2019 and 2024. Swiss `calc_ut` receives UT and applies its own Delta-T conversion; the prototype evaluates its polynomial in TT. The tests compare the tropical mean ascending-node longitude after converting the preview's sidereal Rahu back with the same preview ayanamsha.

The compact polynomial is not the Swiss Ephemeris mean-node algorithm. Swiss Ephemeris documents that its mean node is derived from an adjusted ELP2000-85/Moshier lunar routine, with a deviation from ELP2000-85 below 20 arcseconds over 3000 BCE–3000 CE. The fixtures therefore use a 20-arcsecond envelope as a broad cross-model sanity check, not as proof of sub-arcsecond accuracy or equivalence of the models. Ketu remains defined as exactly 180° from Rahu in this prototype. The comparison does not validate true/osculating nodes, sidereal ayanamsha, or all epochs.

Reference documentation:
- Swiss Ephemeris lunar-node model and its stated comparison with ELP2000-85: https://www.astro.com/swisseph/swisseph.htm
- Swiss Ephemeris 2.10 programming interface for `swe_calc_ut`, mean-node flags and time-scale handling: https://www.astro.com/swisseph/swephprg.htm


## Tithi / Paksha classification validation

Tithi classification is now a separately testable function over the wrapped geocentric Moon-minus-Sun longitude. It divides the 0°–360° elongation circle into 30 equal 12° segments, labels the first 15 Shukla and the next 15 Krishna, and names the 15th tithi as Purnima or Amavasya as appropriate. Regression tests cover all 30 exact boundaries and values 1e-8° before/after each boundary, wraparound, and non-finite input.

Three broad independent classification fixtures derive elongation from the previously recorded Swiss Ephemeris 2.10.03 Moshier apparent geocentric Sun/Moon longitudes: 1990-05-20 and J2000 classify as Krishna Ekadashi; 2024-04-08 classifies as Krishna Amavasya. These test the tithi classifier against independent Sun/Moon coordinates, not a full Panchang tithi-at-local-sunrise result. No local sunrise, civil-date assignment, tithi start/end time, karana, yoga, or regional Panchang convention is implemented here. Those remain separate milestones and the engine remains research-only.


## Apparent direct / retrograde motion validation

The apparent-motion helper estimates geocentric longitude speed with a symmetric finite difference over a one-day interval (samples at UTC instant ±12 hours). A negative signed angular displacement is labelled retrograde, a positive displacement direct, and values within the configured 0.0001°/day threshold stationary. This is a kinematic classification only; it does not imply a Jyotish interpretation.

Regression fixtures compare five retrograde cases against Swiss Ephemeris 2.10.03 `calc_ut` with `SEFLG_MOSEPH`, using central samples at ±0.5 day. The fixtures cover Mercury (2024-04-10), Venus (2023-08-01), Mars (2024-12-10), Jupiter (2024-10-15) and Saturn (2024-07-01). A broad 0.05°/day tolerance is used for cross-engine speed comparisons. A separate Mercury direct-motion case (2024-03-01) checks the positive direction.

This is an initial independent sanity set, not a full station-time validation. The stationary threshold needs calibration against dense reference samples near each planet's stations; the finite-difference window can smooth the exact station instant. No retrograde/stationary interpretation should be exposed in customer reports until station-window fixtures and reviewed Jyotish conventions are added.


### Station-epoch transition fixtures

The motion tests now include ten samples at ±2 days around independently located 2024 station epochs: Mercury direct-to-retrograde and retrograde-to-direct transitions, Mars and Jupiter direct-to-retrograde transitions, and Saturn direct-to-retrograde. Station epochs were located from Swiss Ephemeris 2.10.03 Moshier geocentric longitude-speed sign changes. The test samples intentionally sit two days away from the root, so they validate the direction on each side without pretending to validate the exact station instant or the configured stationary threshold.

This cross-engine test remains a direction sanity check. The finite-difference helper's exact station timing and stationary classification still require denser, sub-day fixtures around each station, including Venus retrograde epochs and slow-moving planets. The one-day symmetric finite difference can smooth the exact zero-speed instant.


### Stationary-threshold contract

The speed-to-status decision is now an exported pure function, separated from ephemeris sampling. Deterministic unit tests cover zero speed, both inclusive threshold edges (±0.0001°/day), values immediately outside the threshold on both sides, and rejection of non-finite input. This verifies the classifier contract independently of ephemeris noise. It does not claim that the current one-day finite-difference sampling can locate a real planet's exact station instant to that threshold; dense independent station-time fixtures remain a separate accuracy requirement.
