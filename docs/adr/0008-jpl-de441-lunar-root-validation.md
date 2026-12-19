# ADR 0008: JPL DE441 independent lunar-root validation

- Status: research protocol proposed; no DE441 roots captured yet.
- Date: 2026-12-19
- Scope: independent reference validation for the 1982–83 new-moon and Lahiri solar-ingress screening set.
- Release status: research_only.

## Decision

Use JPL Horizons backed by DE441 as the independent historical reference source for the 1982–83 event set. Do not describe the existing Swiss Ephemeris Moshier 2.10.03 comparison as a DE441 validation. JPL documents DE441 as the long-span solution extending from approximately 13,200 BCE to 17,191 CE; it is appropriate for historical epochs, while DE440 is generally more accurate in the modern era. The 1982–83 test interval is within the modern observational span, so a future DE440 comparison may also be useful as a sensitivity check, but DE441 is retained here to meet the historical long-span reference requirement.

JPL Horizons exposes selectable time scales (UT, TT, TDB), reference plane, center, vector correction and time precision. Every captured result must preserve the complete Horizons request, response header, retrieval date, and any returned model identification. Do not rely on defaults.

## Event definitions

### New moon

- Event: geocentric apparent conjunction of Moon and Sun, defined as the wrapped difference in apparent geocentric ecliptic longitude crossing zero.
- Center: Earth geocenter (not a topocentric observer).
- Frame: record the exact Horizons reference plane and equinox/frame selected. Do not compare ecliptic-of-date values to J2000 values without an explicit transformation.
- Root: bracket the sign change and refine the event time from a continuous longitude-difference function; do not use a daily sample as the event instant.
- Record the root in TDB as returned/used by the ephemeris calculation and separately convert it to UTC using a documented standards source and leap-second table version.

### Lahiri solar ingress

- Event: geocentric apparent Sun crossing a Lahiri sidereal 30-degree rashi boundary.
- The JPL planetary ephemeris supplies the solar state, not a Lahiri ayanamsha convention. The sidereal transformation is a separate, versioned calculation.
- Record the exact Lahiri/Chitrapaksha definition, including mean/true choice, precession/nutation treatment, epoch/anchor, and implementation/version. Do not silently substitute a generic sidereal mode.
- Compute the solar longitude and ayanamsha in a consistent time scale and frame, then refine the crossing root.
- Preserve the tropical longitude, ayanamsha, resulting sidereal longitude and target boundary at the root so the transformation can be independently reviewed.

## Time-scale contract

JPL DE series are integrated in TDB. Horizons can accept and emit UT or TT for relevant query types and supports TDB for vector queries. UTC, UT1, TT and TDB are not interchangeable labels.

- Preserve the original TDB root as the canonical ephemeris result.
- Convert TDB to TT using the documented relativistic time transformation appropriate to the Horizons/SPICE workflow.
- Convert TT to UT1 using a pinned Delta-T/Earth-orientation source and version.
- Convert UT1 to UTC using a pinned IERS leap-second/EOP record. For 1982–83, record the historical UTC-UT1 relationship and uncertainty rather than treating it as zero.
- Store each scale in a separate field; never name a UT1 timestamp `utc` merely for display convenience.
- If a conversion input is unavailable, mark the UTC result unavailable and retain the TDB/TT root. Do not manufacture an exact UTC value.

## Required capture record

Every accepted reference event must include:

- event ID matching the existing 1982–83 research registry;
- event kind and mathematical root definition;
- target and center identifiers;
- JPL ephemeris identifier (DE441) and Horizons service/query version;
- full request parameters and unmodified response artifact checksum;
- reference plane, frame/equinox, apparent/geometric and correction choices;
- root bracket, solver, convergence tolerance and residual;
- canonical TDB root, derived TT/UT1/UTC values where available;
- Delta-T and EOP/leap-second data source/version and uncertainty;
- Lahiri definition/version for ingress events;
- published candidate, precision and signed delta against the same time-scale value;
- independent reviewer and review date;
- `researchOnly: true` until the release gate is approved.

## Prohibited shortcuts

- Do not use Horizons' daily output rows as exact conjunction or ingress roots.
- Do not compare the current Moshier UT1-labelled-as-UTC values as if they were exact UTC.
- Do not mix geocentric and topocentric positions.
- Do not mix apparent and geometric vectors, or different ecliptic reference planes, without a documented transformation.
- Do not infer the Lahiri sidereal mode from a source title alone.
- Do not promote a close match to an accuracy certificate when the event definition, time scale or reference frame differs.

## Release gate

The historical sequence remains research-only until all ten events have a reproducible independent reference capture, time-scale provenance and matching event conventions; new-moon and ingress residuals are reviewed; the sequence validator passes on the independently sourced roots; and a qualified astronomy reviewer signs off the method. The current Moshier data remain a separate comparison set and must not be relabelled as DE441.

## Primary references

- JPL, *The Planetary and Lunar Ephemerides DE440 and DE441*: https://ssd.jpl.nasa.gov/doc/de440_de441.html
- JPL Horizons API documentation (time type, center, reference plane, vector corrections and query parameters): https://ssd-api.jpl.nasa.gov/doc/horizons.html
- JPL Horizons manual (DE441 coverage and supported bodies): https://ssd.jpl.nasa.gov/horizons/manual.html
- JPL ephemeris export information (SPICE kernels and time argument conventions): https://ssd.jpl.nasa.gov/planets/eph_export.html
