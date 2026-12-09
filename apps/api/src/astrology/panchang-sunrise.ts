import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLocalSunrise, LocalSunriseInput, LocalSunriseResult } from "./local-sunrise";
import { classifyTithi } from "./kundli-calculation";

export const PANCHANG_SUNRISE_ALGORITHM = "geocentric-sun-moon-elongation-at-local-sunrise-v1";

export interface PanchangSunrisePreview {
  releaseStatus: "research_only";
  algorithm: typeof PANCHANG_SUNRISE_ALGORITHM;
  localDate: string;
  timeZone: string;
  sunrise: LocalSunriseResult | null;
  sunLongitudeDegrees: number | null;
  moonLongitudeDegrees: number | null;
  tithiAtSunrise: ReturnType<typeof classifyTithi> | null;
  limitations: string[];
}

/**
 * Research-only sunrise Panchang primitive.
 *
 * Tithi is evaluated from geocentric tropical Moon-Sun elongation at the
 * locally calculated sunrise instant. A common zodiac/ayanamsha rotation
 * cancels from the longitude difference, so no ayanamsha is applied here.
 */
export function calculatePanchangAtLocalSunrise(
  input: LocalSunriseInput,
): PanchangSunrisePreview {
  const sunrise = calculateLocalSunrise(input);
  if (!sunrise) {
    return {
      releaseStatus: "research_only",
      algorithm: PANCHANG_SUNRISE_ALGORITHM,
      localDate: input.localDate,
      timeZone: input.timeZone,
      sunrise: null,
      sunLongitudeDegrees: null,
      moonLongitudeDegrees: null,
      tithiAtSunrise: null,
      limitations: [
        "No local sunrise occurs on the requested civil date at this location.",
        "Research preview only; not enabled for customer-facing Panchang.",
      ],
    };
  }

  const instant = new Date(sunrise.utcInstant);
  const sun = calculateGeocentricTropicalLongitude("sun", instant);
  const moon = calculateGeocentricTropicalLongitude("moon", instant);
  const tithiAtSunrise = classifyTithi(moon.longitudeDegrees - sun.longitudeDegrees);

  return {
    releaseStatus: "research_only",
    algorithm: PANCHANG_SUNRISE_ALGORITHM,
    localDate: input.localDate,
    timeZone: input.timeZone,
    sunrise,
    sunLongitudeDegrees: sun.longitudeDegrees,
    moonLongitudeDegrees: moon.longitudeDegrees,
    tithiAtSunrise,
    limitations: [
      "Tithi uses geocentric apparent ecliptic longitudes at calculated local sunrise.",
      "Tithi start/end instants, karana, yoga, nakshatra-at-sunrise and regional Panchang conventions are not implemented.",
      "Astronomical results require independent ephemeris and traditional Panchang fixture validation.",
      "Research preview only; not enabled for customer-facing Panchang.",
    ],
  };
}
