import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLocalSunrise } from "./local-sunrise";
import { classifyKarana, classifyNityaYoga, classifyNakshatraPada, classifyPanchangTithi } from "./panchang-classifiers";
import { classifyVaraAtSunrise } from "./panchang-vara";
import { calculateTithiBoundaries } from "./panchang-tithi-boundaries";
import { calculateKaranaBoundaries } from "./panchang-karana-boundaries";
import { calculateYogaBoundaries } from "./panchang-yoga-boundaries";
import { calculateNakshatraBoundaries } from "./panchang-nakshatra-boundaries";

export const LOCAL_PANCHANG_MONTH_ALGORITHM = "local-panchang-month-sunrise-snapshot-research-v2";
export const LOCAL_PANCHANG_MONTH_RELEASE_STATUS = "research_only" as const;

export interface LocalPanchangMonthInput {
  year: number;
  month: number;
  timeZone: string;
  latitude: number;
  longitude: number;
  elevationMeters?: number;
}

function validateInput(input: LocalPanchangMonthInput): number {
  if (!input || !Number.isInteger(input.year) || input.year < 1900 || input.year > 2100) {
    throw new RangeError("year must be an integer from 1900 through 2100.");
  }
  if (!Number.isInteger(input.month) || input.month < 1 || input.month > 12) {
    throw new RangeError("month must be an integer from 1 through 12.");
  }
  if (typeof input.timeZone !== "string" || !input.timeZone.trim() || input.timeZone.length > 128) {
    throw new TypeError("A valid IANA timezone is required.");
  }
  new Intl.DateTimeFormat("en", { timeZone: input.timeZone }).format(new Date("2026-01-01T00:00:00Z"));
  if (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) {
    throw new RangeError("latitude must be between -90 and 90.");
  }
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    throw new RangeError("longitude must be between -180 and 180.");
  }
  return new Date(Date.UTC(input.year, input.month, 0)).getUTCDate();
}

/**
 * Compact month grid: one sunrise snapshot per civil date, plus the adjacent
 * Tithi, Karana, Yoga and Nakshatra transition boundaries around that instant.
 * It does not enumerate every transition within the civil day or assign
 * festivals, vrat, lunar month names or muhurta. Every day remains research-only.
 */
export function calculateLocalPanchangMonthPreview(input: LocalPanchangMonthInput) {
  const daysInMonth = validateInput(input);
  const days = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const localDate = `${input.year}-${String(input.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const sunrise = calculateLocalSunrise({
      localDate,
      timeZone: input.timeZone,
      latitude: input.latitude,
      longitude: input.longitude,
      elevationMeters: input.elevationMeters,
    });
    if (!sunrise) {
      days.push({
        localDate,
        sunrise: null,
        vara: null,
        tithi: null,
        nakshatraPada: null,
        karana: null,
        yoga: null,
        tithiBoundaries: null,
        karanaBoundaries: null,
        yogaBoundaries: null,
        nakshatraBoundaries: null,
        limitations: ["No sunrise was found for this local civil date; sunrise-based limbs are unavailable."],
      });
      continue;
    }
    const instant = new Date(sunrise.utcInstant);
    const vara = classifyVaraAtSunrise(sunrise.utcInstant, input.timeZone);
    const sun = calculateGeocentricTropicalLongitude("sun", instant);
    const moon = calculateGeocentricTropicalLongitude("moon", instant);
    const elongation = ((moon.longitudeDegrees - sun.longitudeDegrees) % 360 + 360) % 360;
    days.push({
      localDate,
      sunrise,
      vara,
      tithi: classifyPanchangTithi(elongation),
      nakshatraPada: classifyNakshatraPada(moon.longitudeDegrees, instant),
      karana: classifyKarana(elongation),
      yoga: classifyNityaYoga(sun.longitudeDegrees, moon.longitudeDegrees, instant),
      tithiBoundaries: calculateTithiBoundaries(instant, input.timeZone),
      karanaBoundaries: calculateKaranaBoundaries(instant, input.timeZone),
      yogaBoundaries: calculateYogaBoundaries(instant, input.timeZone),
      nakshatraBoundaries: calculateNakshatraBoundaries(instant, input.timeZone),
      limitations: ["Sunrise snapshot only; adjacent Tithi, Karana, Yoga and Nakshatra transition boundaries are shown, but all transitions throughout the civil day are not enumerated.", "Festivals, vrat, lunar month naming and muhurta are not included in this monthly grid."],
    });
  }
  return {
    algorithm: LOCAL_PANCHANG_MONTH_ALGORITHM,
    releaseStatus: LOCAL_PANCHANG_MONTH_RELEASE_STATUS,
    year: input.year,
    month: input.month,
    timeZone: input.timeZone,
    latitude: input.latitude,
    longitude: input.longitude,
    ...(input.elevationMeters === undefined ? {} : { elevationMeters: input.elevationMeters }),
    days,
    limitations: [
      "Research-only monthly local-location calendar; not a Rashtriya Panchang.",
      "Daily limbs are sampled at local sunrise; adjacent Tithi, Karana, Yoga and Nakshatra transition instants are included as research estimates.",
      "No festival/vrat date is inferred by this compact month preview.",
    ],
  };
}
