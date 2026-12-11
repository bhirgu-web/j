import * as Astronomy from "astronomy-engine";

export type EphemerisBody = "sun" | "moon" | "mercury" | "venus" | "mars" | "jupiter" | "saturn";

const PLANET_BODY = {
  mercury: Astronomy.Body.Mercury,
  venus: Astronomy.Body.Venus,
  mars: Astronomy.Body.Mars,
  jupiter: Astronomy.Body.Jupiter,
  saturn: Astronomy.Body.Saturn
} as const;

export interface TropicalLongitude {
  body: EphemerisBody;
  longitudeDegrees: number;
  latitudeDegrees: number;
  frame: "geocentric_true_ecliptic_of_date";
  zodiac: "tropical";
  provider: "astronomy-engine";
  providerVersion: "2.1.19";
  aberrationCorrected: boolean;
}

function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
}

/**
 * Returns an astronomical geocentric tropical longitude only.
 * This is deliberately NOT a sidereal/Jyotish result: ayanamsha,
 * Lagna, houses, nodes, retrograde classification and tradition rules
 * are separate versioned layers.
 */
export function calculateGeocentricTropicalLongitude(body: EphemerisBody, instant: Date): TropicalLongitude {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError("A valid UTC Date instant is required.");
  }

  let longitudeDegrees: number;
  let latitudeDegrees: number;
  let aberrationCorrected = true;

  if (body === "sun") {
    const position = Astronomy.SunPosition(instant);
    longitudeDegrees = position.elon;
    latitudeDegrees = position.elat;
  } else if (body === "moon") {
    // Use the same apparent geocentric convention as the Sun and planets.
    // EclipticGeoMoon is a geometric lunar position; GeoVector(..., true)
    // applies light-time and aberration corrections before conversion to
    // the true ecliptic of date.
    const vector = Astronomy.GeoVector(Astronomy.Body.Moon, instant, true);
    const position = Astronomy.Ecliptic(vector);
    longitudeDegrees = position.elon;
    latitudeDegrees = position.elat;
  } else {
    const vector = Astronomy.GeoVector(PLANET_BODY[body], instant, true);
    const position = Astronomy.Ecliptic(vector);
    longitudeDegrees = position.elon;
    latitudeDegrees = position.elat;
  }

  if (!Number.isFinite(longitudeDegrees) || !Number.isFinite(latitudeDegrees)) {
    throw new Error("Astronomy Engine returned a non-finite position.");
  }

  return {
    body,
    longitudeDegrees: normalizeDegrees(longitudeDegrees),
    latitudeDegrees,
    frame: "geocentric_true_ecliptic_of_date",
    zodiac: "tropical",
    provider: "astronomy-engine",
    providerVersion: "2.1.19",
    aberrationCorrected
  };
}
