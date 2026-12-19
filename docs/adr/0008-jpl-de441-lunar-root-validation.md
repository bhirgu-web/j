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

## Machine-readable capture gate

The pending event registry is implemented in
`apps/api/src/astrology/panchang-de441-reference-manifest.ts`. It contains
the ten existing event identities and the event definitions, but deliberately
contains no DE441 timestamps or measured residuals. Each record starts as
`pending_capture`; all root, response-checksum, frame/correction, time-scale,
Delta-T/EOP, leap-second and reviewer fields remain null until a real capture
is preserved and reviewed. Solar-ingress records additionally require a
versioned Lahiri definition.

The manifest's Horizons URL is a **request template**, not an approved
production query. Its target, reference plane, correction model, output
fields, and root-refinement procedure must be fixed and reviewed before
retrieval. A vector sample table is only input to a separately documented
root-refinement calculation; it is not itself an event root. Preserve the
raw response bytes and SHA-256 checksum outside source control, then record
the checksum and exact request in the manifest.

Run the manifest tests with:

```sh
pnpm --filter @karma-phal/api test
```

The test suite asserts that the ten event identities match the separate
Swiss Moshier screening registry, that no Moshier timestamp is copied into
the DE441 manifest, and that every capture remains pending while required
provenance is absent. This is a guard against accidental relabelling, not
proof that a DE441 capture has been performed.


## Offline capture inspection utility

A research-only offline utility is available at
`apps/api/src/astrology/panchang-de441-horizons-capture.ts`. It accepts a
JSON envelope containing the unmodified response bytes (base64), their
SHA-256, exact request URL, retrieval timestamp, response header, reviewed
frame/correction declarations, and ordered TDB angle samples. It refuses
unreviewed settings, wrong ephemeris/center identifiers, invalid or unordered
TDB sample times, checksum mismatches, and ambiguous target crossings.

Run it with:

```sh
pnpm --filter @karma-phal/api horizons:sample-root ./capture.json
```

The utility does **not** call Horizons, construct an approved query, parse
arbitrary Horizons output, perform an ephemeris evaluation, or convert TDB to
TT/UT1/UTC. The supplied angle samples must already have been extracted from
a preserved response using a reviewed convention. It unwraps adjacent angles
and computes a linear interpolation between the two samples bracketing the
requested target. This is a reproducibility aid for inspecting a preserved
capture, not iterative numerical root refinement and not a DE441 accuracy
claim. The reported zero angular residual is an algebraic property of the
linear interpolation, not an independent error bound. Coarse samples can
produce materially inaccurate event times.

The included tests use explicitly synthetic response bytes and synthetic
angles only; they are not JPL data and must never be promoted into the
reference manifest. A future reviewed implementation may add an ephemeris
evaluator and bracketed iterative solver once the exact Horizons vector
semantics, time argument handling, frame and correction settings are fixed.
