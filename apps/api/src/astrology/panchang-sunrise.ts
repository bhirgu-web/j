import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLocalSunrise, LocalSunriseInput, LocalSunriseResult } from "./local-sunrise";
import { calculateLinearizedLahiriAyanamsha, classifySiderealCoordinate, classifyTithi } from "./kundli-calculation";
import { calculateTithiBoundaries, TithiBoundaryResult } from "./panchang-tithi-boundaries";
import {
  calculatePanchangLimbTransitionsBetween,
  PanchangLimbTransitionSequence,
} from "./panchang-limb-boundaries";
import {
  classifyKarana,
  classifyNityaYoga,
  KaranaClassification,
  YogaClassification,
} from "./panchang-classifiers";

export const PANCHANG_SUNRISE_ALGORITHM = "geocentric-sun-moon-elongation-at-local-sunrise-v4";

export interface PanchangSunrisePreview {
  releaseStatus: "research_only";
  algorithm: typeof PANCHANG_SUNRISE_ALGORITHM;
  localDate: string;
  timeZone: string;
  sunrise: LocalSunriseResult | null;
  nextSunrise: LocalSunriseResult | null;
  sunLongitudeDegrees: number | null;
  moonLongitudeDegrees: number | null;
  tithiAtSunrise: ReturnType<typeof classifyTithi> | null;
  tithiBoundaries: TithiBoundaryResult | null;
  karanaAtSunrise: KaranaClassification | null;
  yogaAtSunrise: YogaClassification | null;
  nakshatraAtSunrise: ReturnType<typeof classifySiderealCoordinate> | null;
  limbTransitions: {
    karana: PanchangLimbTransitionSequence;
    yoga: PanchangLimbTransitionSequence;
    nakshatra: PanchangLimbTransitionSequence;
  } | null;
  limitations: string[];
}

function nextGregorianDate(localDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!match) throw new TypeError("localDate must use YYYY-MM-DD format.");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const current = new Date(Date.UTC(year, month - 1, day));
  if (
    current.getUTCFullYear() !== year ||
    current.getUTCMonth() !== month - 1 ||
    current.getUTCDate() !== day
  ) {
    throw new TypeError("localDate is not a valid calendar date.");
  }
  current.setUTCDate(current.getUTCDate() + 1);
  return [
    String(current.getUTCFullYear()).padStart(4, "0"),
    String(current.getUTCMonth() + 1).padStart(2, "0"),
    String(current.getUTCDate()).padStart(2, "0"),
  ].join("-");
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
      nextSunrise: null,
      sunLongitudeDegrees: null,
      moonLongitudeDegrees: null,
      tithiAtSunrise: null,
      tithiBoundaries: null,
      karanaAtSunrise: null,
      yogaAtSunrise: null,
      nakshatraAtSunrise: null,
      limbTransitions: null,
      limitations: [
        "No local sunrise occurs on the requested civil date at this location.",
        "Research preview only; not enabled for customer-facing Panchang.",
      ],
    };
  }

  const nextDate = nextGregorianDate(input.localDate);
  const nextSunrise = calculateLocalSunrise({ ...input, localDate: nextDate });
  const instant = new Date(sunrise.utcInstant);
  const sun = calculateGeocentricTropicalLongitude("sun", instant);
  const moon = calculateGeocentricTropicalLongitude("moon", instant);
  const elongation = moon.longitudeDegrees - sun.longitudeDegrees;
  const tithiAtSunrise = classifyTithi(elongation);
  const tithiBoundaries = calculateTithiBoundaries(instant, input.timeZone);
  const karanaAtSunrise = classifyKarana(elongation);
  const yogaAtSunrise = classifyNityaYoga(sun.longitudeDegrees, moon.longitudeDegrees, instant);
  const ayanamshaDegrees = calculateLinearizedLahiriAyanamsha(instant);
  const nakshatraAtSunrise = classifySiderealCoordinate(moon.longitudeDegrees - ayanamshaDegrees);

  const limbTransitions = nextSunrise
    ? {
        karana: calculatePanchangLimbTransitionsBetween(
          "karana", instant, new Date(nextSunrise.utcInstant), input.timeZone,
        ),
        yoga: calculatePanchangLimbTransitionsBetween(
          "yoga", instant, new Date(nextSunrise.utcInstant), input.timeZone,
        ),
        nakshatra: calculatePanchangLimbTransitionsBetween(
          "nakshatra", instant, new Date(nextSunrise.utcInstant), input.timeZone,
        ),
      }
    : null;

  const limitations = [
    "Tithi and Karana use geocentric apparent ecliptic Moon-Sun elongation at calculated local sunrise.",
    "Tithi transition instants are numerically bracketed and bisected in UTC; independent ephemeris fixtures are required for accuracy qualification.",
    "Nitya Yoga uses the preliminary linearized Lahiri ayanamsha and requires independent traditional Panchang fixture validation.",
    "Nakshatra-at-sunrise uses the preliminary linearized Lahiri ayanamsha; independent ephemeris fixtures and traditional Panchang validation are required.",
    "Research preview only; not enabled for customer-facing Panchang.",
  ];
  if (!nextSunrise) {
    limitations.push(
      "The following local sunrise does not occur; Karana, Yoga and Nakshatra day-interval transitions are unavailable for this local date.",
    );
  }

  return {
    releaseStatus: "research_only",
    algorithm: PANCHANG_SUNRISE_ALGORITHM,
    localDate: input.localDate,
    timeZone: input.timeZone,
    sunrise,
    nextSunrise,
    sunLongitudeDegrees: sun.longitudeDegrees,
    moonLongitudeDegrees: moon.longitudeDegrees,
    tithiAtSunrise,
    tithiBoundaries,
    karanaAtSunrise,
    yogaAtSunrise,
    nakshatraAtSunrise,
    limbTransitions,
    limitations,
  };
}
