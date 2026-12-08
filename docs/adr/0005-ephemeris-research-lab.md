# ADR 0005: Ephemeris Research Lab

- Status: Approved for research-foundation implementation; provider integration remains pending.
- Date: 2026-12-07.
- Scope: Pandit/Jyotishi, Admin and Super Admin research portals only.

## Decision

Create a separate, role-protected Astrology Research & Ephemeris Lab to compare independently sourced planetary-longitude observations from:

1. NASA/JPL Horizons current live solution (`JPL_HORIZONS_CURRENT`). DE440/DE441 are not selectable providers unless separately installed and pinned.
2. Indian Astronomical Ephemeris published through IMD's Positional Astronomy Centre.

The registry is a source catalogue and explicitly distinguishes live observation access from pinned kernel providers. The current implementation calls the JPL Horizons API for research observations, but does not download or pin DE440/DE441 kernels, automatically ingest IMD publications, or independently calculate Jyotish planetary positions. The API may calculate angular differences only after all source metadata and coordinate conventions are compatible.

## Role access

- Pandit/Jyotishi: read source metadata, submit and compare observations, and view their own saved comparisons.
- Admin: read all research comparisons and oversee records. Admin cannot configure providers.
- Super Admin: read all records, submit comparisons, and hold the exclusive source-configuration permission.
- Customer: no access to research endpoints. Research data is never automatically copied into customer Kundli outputs.

Every action is enforced by API authentication and database-backed permissions; portal navigation is not a security boundary.

## Comparison requirements

- Store Julian Date and explicitly identify the time scale (UT, TT or TDB); legacy UTC records remain readable. JPL observer tables accept UT or TT, not TDB.
- Identify geocentric or topocentric origin. Topocentric JPL observations require a persisted, verified place and elevation. The annual IAE-2027 comparison is geocentric; do not compare it with topocentric JPL values. Birth place remains recorded for local chart context, Lagna and Bhava work.
- Identify tropical or sidereal frame. Sidereal comparisons must name the ayanamsha.
- Require one NASA/JPL and one Indian Ephemeris observation, the same body set and supported longitudes in [0, 360).
- Preserve source identifiers, versions, raw observations, differences, notes, actor and timestamp.
- Record a signed wrapped angular difference in [-180, 180) and its absolute value.
- Record an audit event for each saved comparison.

## Release gates

- JPL Horizons now supplies live observer-table apparent ecliptic longitude and latitude observations (quantity 31) for the Sun, Moon and planets using a verified place and selected epoch. Both coordinates are retained in the research observation payload; the longitude-only map remains the value used by the current angular-difference model. The comparison API now requires a complete, body-matched longitude/latitude pair and checks that each coordinate longitude agrees with the submitted longitude before any comparison guard is evaluated. Topocentric elevation is converted from the catalog's metres to Horizons' required kilometres. The API records this as the current Horizons solution, not a pinned DE440/DE441 kernel.
- Super Admin can stage IMD/PAC IAE table rows with the official publication URL, printed page, exact table heading, source excerpt, computed SHA-256 excerpt digest, JD, TT time scale, geocentric origin, J2000.5 epoch, explicitly confirmed frame/longitude convention and planet values. New rows remain pending_review until a Super Admin verifies the printed source and records review notes. Admin can inspect all staged rows; Pandit sees verified rows only. This is an auditable manual transcription workflow, not automatic PDF/ZIP extraction.
- JPL data may be described as a live NASA/JPL Horizons observation response, but not as an ISRO calculation or a pinned DE440/DE441 result.
- JPL quantity 31 for Earth-based observers is the apparent position in the IAU76/80 ecliptic-of-date frame. The Horizons manual also documents a distinct standard-epoch ecliptic for non-Earth sites; do not generalize that exception to geocentric Earth-based observations. IMD describes J2000.5 as the publication's standard reference-system epoch. Keep these frame labels distinct. A valid transform must operate on full spherical coordinates as a 3D direction/vector, not by subtracting a scalar precession angle from longitude. It must account for the adopted precession/nutation realization, ecliptic-plane definition, apparent-versus-geometric convention and any Earth-orientation corrections relevant to the requested epoch.
- Current comparison API safeguard: only `JPL_HORIZONS_CURRENT` is accepted as a configured JPL source; DE440/DE441 cannot be selected because no pinned kernel provider is installed. Live JPL quantity 31 observations are IAU76/80 ecliptic-of-date, whereas verified annual IAE imports are recorded at J2000.5. These datasets are deliberately not comparable in the saved-comparison workflow until a validated frame transformation, convention match and independent golden fixtures are implemented. A numeric angular difference is not produced for mismatched frames.
- Automated extraction of the official IAE PDF/ZIP, archive/document checksum verification, cross-frame normalization, independent reference fixtures and documented uncertainty remain future gates. Before implementing the transform, preserve and validate JPL longitude plus latitude, obtain the actual printed IAE table notes defining the J2000.5 system, and build matched-date fixtures from independently verified source rows. The JPL Horizons manual documents IAU76/80 precession/nutation and modern Earth-orientation corrections; a generic SOFA precession/nutation matrix alone must not be assumed to reproduce every Horizons correction. The excerpt digest proves only the exact text submitted to this workflow; it is not a checksum of the original publication file.
- Before customer Kundli use, implement and validate the full Jyotish calculation pipeline separately. Research comparison does not itself implement Lahiri ayanamsha, sidereal conversion, Lagna, Bhava, Nakshatra or interpretation.
- Apply API rate limits and retention/privacy controls before broad public access.

## References

- NASA/JPL Solar System Dynamics: https://ssd.jpl.nasa.gov/
- JPL Horizons: https://ssd.jpl.nasa.gov/horizons/
- Indian Meteorological Department: https://mausam.imd.gov.in/
