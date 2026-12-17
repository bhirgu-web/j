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

## Coordinate-frame validation: precise scope

The provider currently returns geocentric tropical longitudes in the true ecliptic of date:

- Sun: `Astronomy.SunPosition()`.
- Moon: `Astronomy.EclipticGeoMoon()`.
- Mercury through Saturn: `Astronomy.GeoVector(..., true)` followed by `Astronomy.Ecliptic()`.

This fact alone does **not** prove that subtracting the current mean Lahiri scalar is categorically invalid. Swiss Ephemeris documents the traditional sidereal algorithm as `sidereal = tropical - ayanamsha`, while also explicitly warning that its traditional reference-plane construction is not geometrically exact over long spans. It documents separate consistent ecliptic-of-date and reference-epoch projection modes. The exact convention must therefore be chosen and matched in the independent comparison; do not silently treat “mean” and “true” labels as a complete coordinate specification.

The confirmed issue is narrower: the current repository has not yet demonstrated that its linearized J2000 mean Lahiri approximation, Astronomy Engine tropical coordinates, and intended Kundli convention reproduce one explicitly selected reference method across the supported date range. This is a validation gap, not a measured planetary-position error.

Next validation steps:

1. Declare the target convention precisely: traditional Lahiri sidereal positions, or an explicitly selected consistent ecliptic-of-date / reference-epoch projection.
2. Generate complete planetary sidereal-longitude fixtures using a pinned Swiss Ephemeris version, recording ephemeris source, flags, sidereal mode, nutation handling, time scale, and coordinate projection.
3. Compare the current end-to-end outputs (not just the ayanamsha scalar) against those fixtures for Sun through Saturn and the ascendant.
4. Report maximum and RMS angular error, plus whether any error changes Rashi, Nakshatra, Pada, or Lagna classifications.
5. Keep `releaseStatus: research_only` until the convention, error budget, and independent tests are approved.

Do not “fix” this by blindly adding or removing nutation. Such a correction is only valid when it follows the chosen reference convention.

References:
- Swiss Ephemeris 2.10.04, section 2.8.12: traditional subtraction and its limitations; alternative ecliptic-of-date and reference-epoch projections: https://www.astro.com/swisseph/swisseph.htm
- Swiss Ephemeris 2.10.04, section 2.8.5 and Appendix E: Lahiri epoch definition and separate true/mean reference discussions: https://www.astro.com/swisseph/swisseph.htm
- Astronomy Engine 2.1.19 API documentation: https://www.npmjs.com/package/astronomy-engine


## Independent Swiss Ephemeris 2.10.03 convention probe

A local, non-runtime reference probe was run with PySwissEph 2.10.03 (Swiss Ephemeris 2.10.03), Moshier ephemeris mode, and the predefined `SIDM_LAHIRI` mode. No Swiss Ephemeris package or data files were added to the application.

Reproduction details:

- Convert each UTC fixture instant to UT Julian day with `swe.julday(..., GREG_CAL)`.
- Set `swe.set_sid_mode(swe.SIDM_LAHIRI, 0, 0)`.
- Read true ayanamsha with `swe.get_ayanamsa_ex_ut(jd_ut, swe.FLG_MOSEPH)`.
- Read mean ayanamsha with `swe.get_ayanamsa_ex_ut(jd_ut, swe.FLG_MOSEPH | swe.FLG_NONUT)`.
- Direct standard sidereal planetary references use `swe.calc_ut(jd_ut, body, swe.FLG_MOSEPH | swe.FLG_SIDEREAL)`.
- Direct sidereal ascendant references use `swe.houses_ex(jd_ut, latitude, longitude, b'P', swe.FLG_SIDEREAL)`; the ascendant is `ascmc[0]`.
- These are reference-generation instructions only. Swiss Ephemeris is not an application runtime dependency.

### Mean versus true Lahiri at integrated fixture epochs

| UTC instant | Linear mean model (°) | Swiss mean (°) | Swiss true (°) | True − mean (arcsec) |
| --- | ---: | ---: | ---: | ---: |
| 1990-05-20 09:05:00 | 23.7227259266 | 23.7227288768 | 23.7259464363 | +11.5832 |
| 2000-01-01 12:00:00 | 23.8570922505 | 23.8570923538 | 23.8532247484 | −13.9234 |
| 2024-04-08 18:00:00 | 24.1961231261 | 24.1961414383 | 24.1946583473 | −5.3391 |

The linear model is close to the Swiss mean scalar at these sampled instants (maximum difference about 0.066 arcsecond using Swiss UT-to-TT conversion for this probe). The true and mean values are not interchangeable: their difference changes sign and magnitude across the sampled epochs. This is a convention distinction, not by itself proof that either convention is wrong.

### Direct standard sidereal fixture values

The following values are Swiss Ephemeris 2.10.03 Moshier-mode outputs under standard `SIDM_LAHIRI` (true sidereal mode), in decimal degrees. They are independent targets if the product explicitly selects standard Swiss true-Lahiri behavior; they are not automatically the expected values for a mean-Lahiri product.

| UTC instant / location | Ascendant | Sun | Moon | Mercury | Venus | Mars | Jupiter | Saturn |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1990-05-20 09:05 UTC; 26.9124, 75.7873 | 156.097077982 | 35.370113491 | 337.790819964 | 14.604675959 | 354.675411360 | 328.225972755 | 76.753050654 | 271.422246501 |
| 2000-01-01 12:00 UTC; 0, 0 | 347.520677119 | 256.515697189 | 199.470552952 | 248.036052521 | 217.712575840 | 304.110090832 | 1.399807823 | 16.542416470 |
| 2024-04-08 18:00 UTC; −33.8688, 151.2093 | 326.265662297 | 355.191568554 | 354.988034509 | 0.612454147 | 340.232576228 | 318.845531891 | 24.847957913 | 320.259081606 |

The existing integrated test compares the provider's tropical coordinates with independent Swiss tropical fixtures, then subtracts the implementation's own returned ayanamsha. It therefore validates tropical-provider agreement and the conversion wiring, but it does **not** independently certify the selected sidereal ayanamsha or the complete sidereal result. The direct values above make the unresolved target convention explicit.

### Decision required before changing calculation code

The implementation currently subtracts a linearized **mean** Lahiri scalar from provider coordinates documented as true ecliptic-of-date tropical coordinates. Before tightening end-to-end sidereal tolerances or changing nutation handling, choose one target:

1. Standard Swiss `SIDM_LAHIRI` true sidereal positions; or
2. A specifically defined mean-coordinate / mean-Lahiri convention, with both the tropical coordinate treatment and ayanamsha reference specified.

Do not silently compare one target to the other. Keep the preview research-only until one target is selected and end-to-end independent fixtures, error budgets, and classification-boundary checks pass.


## Swiss API guidance: use direct sidereal outputs as the oracle

The Swiss Ephemeris programming documentation makes an important distinction:

- `get_ayanamsa_ex_ut()` returns the ayanamsha with nutation unless `FLG_NONUT` is set. The value is useful for displaying the ayanamsha.
- Swiss explicitly recommends **not** calculating sidereal planetary positions by subtracting the ayanamsha function from tropical positions; for planets, use `calc_ut(..., FLG_SIDEREAL)`.
- The standard sidereal algorithm is traditionally described as tropical longitude minus ayanamsha, but Swiss also documents reference-plane limitations and its more consistent sidereal projection modes.

Therefore, the direct `SIDM_LAHIRI` values in the new regression test are the authoritative cross-engine comparison targets for the selected standard Swiss Lahiri mode. The test's current tolerances are deliberately broad cross-model envelopes; they do not make the in-house mean-Lahiri implementation equivalent to Swiss Ephemeris. A future implementation must either reproduce the selected direct sidereal convention with independent tests or document and approve a different convention and error budget.

Swiss API reference: https://www.astro.com/swisseph/swephprg.htm (section 12.2; sidereal positions via `swe_calc_ut` with `SEFLG_SIDEREAL`).
