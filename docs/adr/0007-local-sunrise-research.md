# Local sunrise calculation — research milestone

Status: implemented on the Kundli research branch; pending CI and independent reference review. Not customer-enabled.

## Contract

The API helper accepts a Gregorian local civil date (YYYY-MM-DD), an IANA timezone, latitude, longitude, and optional elevation. It resolves local midnight to UTC using the runtime's IANA timezone database, then asks Astronomy Engine for the next apparent solar rise. The returned event is accepted only when it formats back to the requested local civil date. The result records both the UTC instant and local wall-clock time.

The calculation delegates apparent upper-limb visibility and standard atmospheric refraction to Astronomy Engine's SearchRiseSet implementation. Its refraction model is a typical fixed atmospheric correction, not live weather-based pressure/temperature/humidity. Elevation is passed to the observer model. The result is therefore an astronomical estimate, not a claim of observed horizon visibility for obstructed terrain.

## Edge cases and validation

- Invalid Gregorian dates, invalid IANA zones, invalid coordinates, and out-of-range elevation are rejected.
- DST is resolved through IANA timezone rules rather than a hard-coded UTC offset.
- If no sunrise occurs on the requested local civil date (including polar day/night), the helper returns null; callers must not fabricate a time.
- The local-midnight resolver rejects dates where midnight itself is nonexistent or ambiguous under timezone rules rather than silently shifting the civil date.
- Tests cover Jaipur, a New York DST transition, a Tromsø polar-day case, and invalid inputs.

## Not yet included

This milestone does not assign tithi at sunrise, calculate tithi start/end times, karana, yoga, or a full Panchang. Regional Panchang conventions can differ. Before customer release, compare sunrise results with independently sourced, location/date-specific reference tables across latitudes, elevations, DST transitions, and polar edge cases; record the reference source, convention, and tolerance. The complete Kundli engine remains research-only.
