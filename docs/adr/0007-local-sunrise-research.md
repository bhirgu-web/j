# Local sunrise calculation — research milestone

Status: implemented on the Kundli research branch; CI #2128 passed. Independent reference review and broader edge-case validation remain pending. Not customer-enabled.

## Contract

The API helper accepts a Gregorian local civil date (YYYY-MM-DD), an IANA timezone, latitude, longitude, and optional elevation. It resolves local midnight to UTC using the runtime's IANA timezone database, then asks Astronomy Engine for the next apparent solar rise. The returned event is accepted only when it formats back to the requested local civil date. The result records both the UTC instant and local wall-clock time.

The calculation delegates apparent upper-limb visibility and standard atmospheric refraction to Astronomy Engine's SearchRiseSet implementation. Its refraction model is a typical fixed atmospheric correction, not live weather-based pressure/temperature/humidity. Elevation is passed to the observer model. The result is therefore an astronomical estimate, not a claim of observed horizon visibility for obstructed terrain.

## Edge cases and validation

- Invalid Gregorian dates, invalid IANA zones, invalid coordinates, and out-of-range elevation are rejected.
- DST is resolved through IANA timezone rules rather than a hard-coded UTC offset.
- If no sunrise occurs on the requested local civil date (including polar day/night), the helper returns null; callers must not fabricate a time.
- The local-midnight resolver verifies that its resolved instant formats as 00:00 on the requested local date. Nonexistent-midnight dates are rejected. Ambiguous-midnight detection has not yet been independently verified and remains an explicit edge-case follow-up; do not assume it is rejected.
- Tests cover Jaipur, a New York DST transition, a Tromsø polar-day case, and invalid inputs. These currently verify broad expected time windows, not a measured accuracy tolerance.

## Not yet included

This milestone does not assign tithi at sunrise, calculate tithi start/end times, karana, yoga, or a full Panchang. Regional Panchang conventions can differ. Before customer release, compare exact sunrise instants with independently sourced, location/date-specific reference tables across latitudes, elevations, DST transitions, and polar edge cases; record the reference source, convention, and tolerance. Add explicit nonexistent- and ambiguous-midnight tests. The complete Kundli engine remains research-only.
