# Vimshottari year-length conventions (research-only)

## Supported software conventions

The Dasha calculators accept an optional `yearLengthDays` input:

- `365.25` — backward-compatible default (Julian-year convention).
- `360` — 12 × 30-day / Savana-style comparative convention.
- `365.2425` — mean Gregorian-year candidate.
- `365.25636` — mean sidereal-year candidate.

The additional values are supported for controlled comparison, not because the project has selected or certified them as the correct convention for every Jyotish lineage. Published software and practitioner references explicitly document differing choices: P. V. R. Narasimha Rao describes the year-length controversy and his use of 360-day Savana years for Nakshatra Dashas; AstroScorpio uses 365.2425 days while noting other conventions; Kundly documents a 365.2564-day mean sidereal year; JyotiPy documents 365.25 as a common default and alternatives. See:

- P. V. R. Narasimha Rao, *Vedic Astrology: An Integrated Approach*, Table 38 and the discussion of the meaning of a Dasha year: https://storage.yandexcloud.net/j108/library/rptviqw0/P.V.R._Narasimha_Rao_-_Vedic_Astrology_-_An_Integrated_Approach.pdf#page=190
- AstroScorpio methodology: https://astroscorpio.com/methodology
- Kundly year-length comparison: https://getkundly.com/learn/vimshottari-dasha/
- JyotiPy convention note: https://jyotipy.readthedocs.io/en/stable/api/dasha.html

These references demonstrate variation in practice and software; they do not establish a universal canonical value. The 365.2425 and 365.25636 candidates are named approximations, not claims that every practitioner using a Gregorian or sidereal convention uses exactly these decimals.

## Scale of date drift

For a fixed elapsed Dasha-year count, the date difference caused solely by two year-length choices is:

`elapsedDashaYears × (candidateYearLengthDays − comparisonYearLengthDays)`.

Over 120 Dasha years, relative to the current 365.25-day default:

| Candidate | Difference over 120 Dasha years |
|---|---:|
| 360 | −630 days |
| 365.2425 | −0.9 days |
| 365.25636 | +0.7632 days |

This isolates year-length arithmetic only. Actual chart outputs can also differ because of birth time, time-zone conversion, Moon longitude, ayanamsha, ephemeris, and rounding.

## Consistency rules

Pass the same `yearLengthDays` value to the top-level Mahadasha, birth-preview, or full-timeline calculator. The integrated birth and full-timeline functions propagate it through Antardasha, Pratyantardasha, and Sookshma. Sookshma records retain the selected value, and the Prana adapter carries that metadata forward.

Standalone Antardasha/Pratyantardasha/Sookshma calls also accept `yearLengthDays`; their supplied full Mahadasha interval must match the selected convention. The default remains 365.25 when the option is omitted.

Prana subdivides a supplied complete Sookshma interval by proportional Vimshottari lord fractions. It does not independently create a calendar-year duration; it carries the parent interval's convention metadata.

## Regression coverage

The convention tests verify all four values through the integrated birth preview and complete nine-Mahadasha timeline. For the two additional solar-year candidates, they also verify that Antardasha, Pratyantardasha, Sookshma, and on-demand Prana metadata preserve the selected value. Existing 360-day and 365.25-day regression coverage remains in place.

## Release gate

All these modules remain `research_only`. Supporting a convention does not make it the production default or certify it for a particular lineage. Before selecting a production convention, obtain review from a qualified Jyotish practitioner, identify the exact textual/lineage convention, and validate worked examples including boundary rounding and local-calendar presentation. Record the chosen convention with every generated chart so dates can be reproduced. No public Kundli or prediction API is enabled by this work.
