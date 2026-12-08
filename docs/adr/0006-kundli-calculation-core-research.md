# Kundli calculation core — research milestone

Status: first integrated calculation prototype; research-only and not customer-enabled.

## Included

- Geocentric tropical Sun, Moon, Mercury, Venus, Mars, Jupiter and Saturn positions through the existing Astronomy Engine adapter.
- A versioned, linearized Lahiri/Chitrapaksha reference offset anchored at J2000.
- Sidereal Rashi, Nakshatra and Pada classification.
- Mean Rahu/Ketu from a standard polynomial approximation for the ascending lunar node.
- Tropical ascendant from Greenwich apparent sidereal time, selected longitude, geodetic latitude and true obliquity; converted to sidereal.
- Explicit whole-sign house assignment and Moon-Sun elongation-based tithi.

## Important limitations

This milestone is a research preview, not a verified or customer-facing Kundli engine. The linearized ayanamsha is a preliminary approximation, not a complete implementation of an authoritative Lahiri ephemeris. Mean nodes are used. Whole-sign houses are the only implemented house model. Dasha, aspects, yogas, divisional charts, Panchang sunrise-dependent values, and tradition-specific interpretations are not included.

Before any customer release, add independently sourced dated golden fixtures for planetary longitudes, ayanamsha, Lagna, sign/nakshatra/pada boundaries, tithi and node positions. Compare against independent ephemerides and reviewed Jyotish references across dates, latitudes, longitudes and time zones. Record tolerances and source/version metadata. Do not silently change calculation settings.

Birth-time and place verification remain prerequisites. The calculation must only receive a UTC instant and coordinates resolved from the server's verified birth-place record; never trust client-supplied verification status or coordinates.
