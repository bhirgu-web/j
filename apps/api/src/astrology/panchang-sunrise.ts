import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLocalSunrise, calculateLocalSunset, LocalSunriseInput, LocalSunriseResult, LocalSunsetResult } from "./local-sunrise";
import { calculateLinearizedLahiriAyanamsha, classifySiderealCoordinate, classifyTithi } from "./kundli-calculation";
import { calculateTithiBoundaries, TithiBoundaryResult } from "./panchang-tithi-boundaries";
import {
  classifyKarana,
  classifyNityaYoga,
  classifyVara,
  VaraClassification,
  KaranaClassification,
  YogaClassification,
} from "./panchang-classifiers";

export const PANCHANG_SUNRISE_ALGORITHM = "geocentric-sun-moon-elongation-at-local-sunrise-v6";

export interface PanchangSunrisePreview {
  releaseStatus: "research_only";
  algorithm: typeof PANCHANG_SUNRISE_ALGORITHM;
  localDate: string;
  timeZone: string;
  sunrise: LocalSunriseResult | null;
  sunset: LocalSunsetResult | null;
  nextSunrise: LocalSunriseResult | null;
  daylightDurationMinutes: number | null;
  varaAtSunrise: VaraClassification | null;
  sunLongitudeDegrees: number | null;
  moonLongitudeDegrees: number | null;
  tithiAtSunrise: ReturnType<typeof classifyTithi> | null;
  tithiBoundaries: TithiBoundaryResult | null;
  karanaAtSunrise: KaranaClassification | null;
  yogaAtSunrise: YogaClassification | null;
  nakshatraAtSunrise: ReturnType<typeof classifySiderealCoordinate> | null;
  limitations: string[];
}

/**
 * Research-only sunrise Panchang primitive.
 *
 * Tithi and Karana use geocentric tropical Moon-Sun elongation. Nitya Yoga
 * uses the sum of geocentric sidereal Sun and Moon longitudes with the
 * versioned preliminary Lahiri ayanamsha. Traditional sunrise and regional
 * conventions still require independent validation.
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
      sunset: null,
      nextSunrise: null,
      daylightDurationMinutes: null,
      varaAtSunrise: null,
      sunLongitudeDegrees: null,
      moonLongitudeDegrees: null,
      tithiAtSunrise: null,
      tithiBoundaries: null,
      karanaAtSunrise: null,
      yogaAtSunrise: null,
      nakshatraAtSunrise: null,
      limitations: [
        "No local sunrise occurs on the requested civil date at this location.",
        "Lunar month (Amanta/Purnimanta), Adhika Masa, regional month conventions and festival/vrata calendars are not implemented.",
      "Sunrise-based five-limb output is a research calculation; muhurta, choghadiya, regional observance rules and practitioner-approved festival decisions are not implemented.",
      "Research preview only; not enabled for customer-facing Panchang.",
      ],
    };
  }

  const sunset = calculateLocalSunset(input);
  const nextDate = new Date(Date.parse(`${input.localDate}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10);
  const nextSunrise = calculateLocalSunrise({ ...input, localDate: nextDate });
  const daylightDurationMinutes = sunset
    ? (Date.parse(sunset.utcInstant) - Date.parse(sunrise.utcInstant)) / 60_000
    : null;
  const instant = new Date(sunrise.utcInstant);
  const varaAtSunrise = classifyVara(input.localDate);
  const sun = calculateGeocentricTropicalLongitude("sun", instant);
  const moon = calculateGeocentricTropicalLongitude("moon", instant);
  const elongation = moon.longitudeDegrees - sun.longitudeDegrees;
  const tithiAtSunrise = classifyTithi(elongation);
  const tithiBoundaries = calculateTithiBoundaries(instant, input.timeZone);
  const karanaAtSunrise = classifyKarana(elongation);
  const yogaAtSunrise = classifyNityaYoga(sun.longitudeDegrees, moon.longitudeDegrees, instant);
  const ayanamshaDegrees = calculateLinearizedLahiriAyanamsha(instant);
  const nakshatraAtSunrise = classifySiderealCoordinate(moon.longitudeDegrees - ayanamshaDegrees);

  return {
    releaseStatus: "research_only",
    algorithm: PANCHANG_SUNRISE_ALGORITHM,
    localDate: input.localDate,
    timeZone: input.timeZone,
    sunrise,
    sunset,
    nextSunrise,
    daylightDurationMinutes,
    varaAtSunrise,
    sunLongitudeDegrees: sun.longitudeDegrees,
    moonLongitudeDegrees: moon.longitudeDegrees,
    tithiAtSunrise,
    tithiBoundaries,
    karanaAtSunrise,
    yogaAtSunrise,
    nakshatraAtSunrise,
    limitations: [
      "Sunset and next sunrise delimit the local sunrise-to-sunrise day window; daylight duration is their apparent-solar interval.",
      "Vara is assigned from the local civil weekday on which sunrise occurs.",
      "Tithi and Karana use geocentric apparent ecliptic Moon-Sun elongation at calculated local sunrise.",
      "Tithi transition instants are numerically bracketed and bisected in UTC; independent ephemeris fixtures are required for accuracy qualification.",
      "Nitya Yoga uses the preliminary linearized Lahiri ayanamsha and requires independent traditional Panchang fixture validation.",
      "Nakshatra-at-sunrise uses the preliminary linearized Lahiri ayanamsha; independent ephemeris fixtures and traditional Panchang validation are required.",
      "Research preview only; not enabled for customer-facing Panchang.",
    ],
  };
}
