import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLocalMoonEvents } from "./local-moon-events";
import { calculateLocalSunrise } from "./local-sunrise";
import { calculateLocalSunset } from "./local-sunset";
import { classifyKarana, classifyNityaYoga, classifyNakshatraPada, classifyPanchangTithi } from "./panchang-classifiers";
import { calculateTithiBoundaries } from "./panchang-tithi-boundaries";
import { classifyVaraAtSunrise } from "./panchang-vara";
import { calculateNakshatraBoundaries } from "./panchang-nakshatra-boundaries";

export const LOCAL_PANCHANG_DAY_ALGORITHM = "local-panchang-sunrise-snapshot-v1";
export const LOCAL_PANCHANG_DAY_RELEASE_STATUS = "research_only" as const;

export interface LocalPanchangDayInput {
  localDate: string;
  timeZone: string;
  latitude: number;
  longitude: number;
  elevationMeters?: number;
  heightAboveGroundMeters?: number;
}

export interface LocalPanchangDayPreview {
  releaseStatus: typeof LOCAL_PANCHANG_DAY_RELEASE_STATUS;
  algorithm: typeof LOCAL_PANCHANG_DAY_ALGORITHM;
  localDate: string;
  timeZone: string;
  sunrise: ReturnType<typeof calculateLocalSunrise>;
  sunset: ReturnType<typeof calculateLocalSunset>;
  moonrise: ReturnType<typeof calculateLocalMoonEvents>["moonrise"];
  moonset: ReturnType<typeof calculateLocalMoonEvents>["moonset"];
  snapshotUtc: string | null;
  vara: ReturnType<typeof classifyVaraAtSunrise> | null;
  tithi: ReturnType<typeof classifyPanchangTithi> | null;
  nakshatraPada: ReturnType<typeof classifyNakshatraPada> | null;
  karana: ReturnType<typeof classifyKarana> | null;
  yoga: ReturnType<typeof classifyNityaYoga> | null;
  tithiBoundaries: ReturnType<typeof calculateTithiBoundaries> | null;
  nakshatraBoundaries: ReturnType<typeof calculateNakshatraBoundaries> | null;
  limitations: string[];
}

/**
 * Research-only local Panchang snapshot evaluated at local sunrise.
 * This is a composition layer, not a complete daily Panchang: lunar month,
 * regional observances and non-tithi
 * transition boundaries are deliberately not inferred here.
 */
export function calculateLocalPanchangDayPreview(
  input: LocalPanchangDayInput,
): LocalPanchangDayPreview {
  if (!input || typeof input !== "object") throw new TypeError("Local Panchang input is required.");
  const observer = {
    localDate: input.localDate,
    timeZone: input.timeZone,
    latitude: input.latitude,
    longitude: input.longitude,
    elevationMeters: input.elevationMeters,
    heightAboveGroundMeters: input.heightAboveGroundMeters,
  };
  const sunrise = calculateLocalSunrise(observer);
  const sunset = calculateLocalSunset(observer);
  const moonEvents = calculateLocalMoonEvents(observer);

  if (!sunrise) {
    return {
      releaseStatus: LOCAL_PANCHANG_DAY_RELEASE_STATUS,
      algorithm: LOCAL_PANCHANG_DAY_ALGORITHM,
      localDate: input.localDate,
      timeZone: input.timeZone,
      sunrise,
      sunset,
      moonrise: moonEvents.moonrise,
      moonset: moonEvents.moonset,
      snapshotUtc: null,
      vara: null,
      tithi: null,
      nakshatraPada: null,
      karana: null,
      yoga: null,
      tithiBoundaries: null,
      nakshatraBoundaries: null,
      limitations: [
        "No sunrise was found on this local civil date; sunrise-based Panchang limbs are not calculated.",
        "Research-only preview; not enabled for customer-facing Panchang.",
      ],
    };
  }

  const instant = new Date(sunrise.utcInstant);
  const vara = classifyVaraAtSunrise(sunrise.utcInstant, input.timeZone);
  const sun = calculateGeocentricTropicalLongitude("sun", instant);
  const moon = calculateGeocentricTropicalLongitude("moon", instant);
  const elongation = ((moon.longitudeDegrees - sun.longitudeDegrees) % 360 + 360) % 360;
  const tithi = classifyPanchangTithi(elongation);
  const nakshatraPada = classifyNakshatraPada(moon.longitudeDegrees, instant);
  const karana = classifyKarana(elongation);
  const yoga = classifyNityaYoga(sun.longitudeDegrees, moon.longitudeDegrees, instant);
  const tithiBoundaries = calculateTithiBoundaries(instant, input.timeZone);
  const nakshatraBoundaries = calculateNakshatraBoundaries(instant, input.timeZone);

  return {
    releaseStatus: LOCAL_PANCHANG_DAY_RELEASE_STATUS,
    algorithm: LOCAL_PANCHANG_DAY_ALGORITHM,
    localDate: input.localDate,
    timeZone: input.timeZone,
    sunrise,
    sunset,
    moonrise: moonEvents.moonrise,
    moonset: moonEvents.moonset,
    snapshotUtc: instant.toISOString(),
    vara,
    tithi,
    nakshatraPada,
    karana,
    yoga,
    tithiBoundaries,
    nakshatraBoundaries,
    limitations: [
      "Tithi, Nakshatra, Karana and Yoga are evaluated at local sunrise; transition boundaries are supplied for Tithi and Nakshatra.",
      "Yoga uses the preliminary linearized Lahiri ayanamsha and requires independent ephemeris and tradition validation.",
      "Lunar month, samvatsara, Rahu Kaal, Yamaganda, Gulika, Choghadiya, festivals, vrat and muhurta are not included.",
      "Moonrise/Moonset horizon convention requires independent validation against authoritative local references.",
      "Research-only local-location Panchang; not a Rashtriya Panchang profile.",
    ],
  };
}
