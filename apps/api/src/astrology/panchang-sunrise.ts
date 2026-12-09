import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLocalSunrise, LocalSunriseInput, LocalSunriseResult } from "./local-sunrise";
import { classifyTithi } from "./kundli-calculation";
import { calculateTithiBoundaries, TithiBoundaryResult } from "./panchang-tithi-boundaries";

export const PANCHANG_SUNRISE_ALGORITHM = "geocentric-sun-moon-elongation-at-local-sunrise-v2";

export interface PanchangSunrisePreview {
  releaseStatus: "research_only";
  algorithm: typeof PANCHANG_SUNRISE_ALGORITHM;
  localDate: string;
  timeZone: string;
  sunrise: LocalSunriseResult | null;
  sunLongitudeDegrees: number | null;
  moonLongitudeDegrees: number | null;
  tithiAtSunrise: ReturnType<typeof classifyTithi> | null;
  tithiBoundaries: TithiBoundaryResult | null;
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
      tithiBoundaries: null,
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
  const tithiBoundaries = calculateTithiBoundaries(instant, input.timeZone);

  return {
    releaseStatus: "research_only",
    algorithm: PANCHANG_SUNRISE_ALGORITHM,
    localDate: input.localDate,
    timeZone: input.timeZone,
    sunrise,
    sunLongitudeDegrees: sun.longitudeDegrees,
    moonLongitudeDegrees: moon.longitudeDegrees,
    tithiAtSunrise,
    tithiBoundaries,
    limitations: [
      "Tithi uses geocentric apparent ecliptic longitudes at calculated local sunrise.",
      "Tithi transition instants are numerically bracketed and bisected in UTC; independent ephemeris fixtures are required for accuracy qualification.",
      "Karana, yoga, nakshatra-at-sunrise and regional Panchang conventions are not implemented.",
      "Research preview only; not enabled for customer-facing Panchang.",
    ],
  };
}
