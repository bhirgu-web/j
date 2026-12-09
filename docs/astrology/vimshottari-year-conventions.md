# Vimshottari year-length conventions (research-only)

## Supported software conventions

The Dasha calculators accept an optional `yearLengthDays` input:

- `365.25` — backward-compatible default, representing the Julian-year software convention.
- `360` — an explicitly selectable alternative for comparative research.

This list is a software configuration choice. It does **not** certify either value as universally canonical for every Jyotish lineage, text, calendar, or practitioner.

## Consistency rules

Pass the same `yearLengthDays` value to the top-level Mahadasha, birth-preview, or full-timeline calculator. The integrated birth and full-timeline functions propagate it through Antardasha, Pratyantardasha, and Sookshma. Sookshma records retain the selected value, and the Prana adapter carries that metadata forward.

Standalone Antardasha/Pratyantardasha/Sookshma calls also accept `yearLengthDays`; their supplied full Mahadasha interval must match the selected convention. The default remains 365.25 when the option is omitted.

Prana subdivides a supplied complete Sookshma interval by proportional Vimshottari lord fractions. It does not independently create a calendar-year duration; it carries the parent interval's convention metadata.

## Release gate

All these modules remain `research_only`. No public Kundli or prediction API is enabled by this change. Before selecting a production default, obtain review from a qualified Jyotish practitioner, identify the exact textual/lineage convention, and validate worked examples including boundary rounding and local-calendar presentation. Do not infer that a 360-day setting is validated merely because the software supports it.
