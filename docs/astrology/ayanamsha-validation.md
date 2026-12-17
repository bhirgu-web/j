# Kundli Lahiri Ayanamsha Validation

Status: research-only validation note. This document does not authorize production release.

## Current implementation

The research preview currently uses `lahiri-linearized-mean-j2000-tt-v2`:

- J2000 mean reference: 23°51′25.532″ at 2000-01-01 12:00 TT.
- Fixed annual rate: 50.290966 arcseconds per Julian year.
- Time input is UTC; Astronomy Engine converts the instant to TT before evaluating the linear model.
- This is a linear approximation, not a call to Swiss Ephemeris and not proof of exact agreement with every Lahiri implementation.

## Reference families must remain distinct

Swiss Ephemeris documentation distinguishes:

1. Post-1985 standard Lahiri, `SE_SIDM_LAHIRI`: the revised 21 March 1956 epoch value is 23°15′00.658″ at 0:00 TDT. Its documented modern reconstruction uses IAU 1976 precession and Wahr 1980 nutation for the historical IAE comparison.
2. Original ICRC / pre-1985 Lahiri, `SE_SIDM_LAHIRI_ICRC`: 23°15′00.000″ at the same epoch. This is a separate historical definition.

Do not mix these modes or their fixtures.

## Existing mean-reference fixtures

The current tests include Swiss Ephemeris Appendix E mean-Lahiri values:

| TT date | Mean Lahiri reference |
| --- | ---: |
| 1989-01-01 00:00 | 23°42′12.3717″ |
| 1990-01-01 00:00 | 23°43′02.6259″ |
| 2000-01-01 12:00 | 23°51′25.5324″ |
| 2019-01-01 12:00 | 24°07′21.1353″ |
| 2020-01-01 12:00 | 24°08′11.3962″ |

The Appendix E mean comparisons use `-nonut` and the historical IAU 1976 sidereal test mode (`-sidbit8192`). The test-mode flag is for reproducing historical IAE values; Swiss Ephemeris explicitly warns not to use it for normal horoscope calculations.

## Important fixture trap

The 21 March 1956 epoch values above are documented as true ayanamsha values, while the J2000/1989/1990/2019/2020 table above contains mean values. The documentation notes nutation on the 1956 date was over 16 arcseconds. Therefore, the 1956 true epoch value must not be compared directly to this implementation's mean-Lahiri output as if they were the same quantity.

## Next validation gates

1. Generate a reproducible fixture set directly with a pinned Swiss Ephemeris version and explicitly recorded flags, time scale, and sidereal mode.
2. Keep separate fixture sets for post-1985 standard Lahiri and pre-1985 ICRC Lahiri.
3. Record both mean and true ayanamsha only when the fixture explicitly identifies nutation handling.
4. Compare the current linear model against independent fixtures across the supported birth-date range; report maximum and RMS angular error, not only pass/fail.
5. Add boundary tests showing whether the measured ayanamsha error can change Rashi, Nakshatra, Pada, or Lagna classifications.
6. Keep `releaseStatus: research_only` until the agreed error budget and independent test suite pass.

## Sources

- Swiss Ephemeris 2.10.04 documentation, section 2.8.5 (Lahiri definitions): https://www.astro.com/swisseph/swisseph.htm
- Swiss Ephemeris 2.10.04 documentation, Appendix E (IAE/ICRC comparison and `swetest` commands): https://www.astro.com/swisseph/swisseph.htm
- Repository tests: `apps/api/src/astrology/kundli-calculation.spec.ts` and `apps/api/src/astrology/kundli-ayanamsha-historical-reference.spec.ts`

## Newly identified frame-consistency blocker

The current planetary provider returns true ecliptic-of-date (ECT) longitudes:

- Sun: `Astronomy.SunPosition()` (true equinox of date).
- Moon: `Astronomy.EclipticGeoMoon()` (ECT).
- Mercury through Saturn: `Astronomy.GeoVector(..., true)` followed by `Astronomy.Ecliptic()` (ECT).

Astronomy Engine documents ECT as corrected for precession and nutation. The current ayanamsha implementation, however, is explicitly a *mean* Lahiri linear model. Subtracting a mean ayanamsha from true-ecliptic longitudes mixes reference frames. The resulting sidereal longitudes are therefore not yet validated as a consistent mean or true sidereal coordinate set.

This is a release blocker, not a proven numeric error estimate. Do not patch it by blindly adding a generic nutation value: the correction must match the selected Lahiri definition, reference epoch, precession/nutation model, and the planetary coordinate frame.

Before changing calculation code, choose and test one coherent route:

1. **Mean-coordinate route:** transform all provider positions to the matching mean ecliptic/equinox of date, then subtract the matching mean Lahiri ayanamsha; or
2. **True-coordinate route:** use true-ecliptic positions and a true Lahiri ayanamsha generated from the same documented precession/nutation convention.

The independent reference suite must compare the complete sidereal longitudes (not only the ayanamsha scalar), and record the exact Swiss Ephemeris flags and time scale. Keep the calculation research-only until this gate passes.

References:
- Astronomy Engine 2.1.19 API documentation: `Ecliptic()` converts to true ecliptic of date; `EclipticGeoMoon()` reports ECT coordinates: https://www.npmjs.com/package/astronomy-engine
- Swiss Ephemeris programming documentation: sidereal planetary positions should be obtained with `swe_calc_ut()` / `swe_calc()` and `SEFLG_SIDEREAL`; ayanamsha APIs have distinct nutation handling: https://www.astro.com/swisseph/swephprg.pdf
- U.S. Naval Observatory Circular 179: nutation in longitude shifts ecliptic longitude by `dpsi`: https://aa.usno.navy.mil/downloads/Circular_179.pdf
