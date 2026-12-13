import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLocalMoonEvents } from "./local-moon-events";
import { calculateLocalSunrise } from "./local-sunrise";
import { calculateLocalSunset } from "./local-sunset";
import { classifyKarana, classifyNityaYoga, classifyNakshatraPada, classifyPanchangTithi } from "./panchang-classifiers";
import { calculateTithiBoundaries } from "./panchang-tithi-boundaries";
import { calculateKaranaBoundaries } from "./panchang-karana-boundaries";
import { calculateYogaBoundaries } from "./panchang-yoga-boundaries";
import { classifyVaraAtSunrise } from "./panchang-vara";
import { calculateNakshatraBoundaries } from "./panchang-nakshatra-boundaries";
import { calculateDaytimeMuhurtaIntervals } from "./daytime-muhurta-intervals.research";
import { calculateHoraPeriods } from "./hora-periods.research";
import { calculateChoghadiya } from "./choghadiya-periods.research";
import { calculatePanchangLunationResearch } from "./panchang-lunation.research";
import { enumeratePanchangDayTransitionsResearch } from "./panchang-day-transition-enumerator.research";
import { resolvePanchangDayPeriodsResearch, type PanchangDayPeriodConvention } from "./panchang-daylight-segments.research";
import { resolveChoghadiyaResearch, type ChoghadiyaConvention } from "./panchang-choghadiya.research";
import { resolvePanchangLunarMonthNamingResearch, type LunarMonthNamingConvention } from "./panchang-lunar-month.naming.research";
import type { PanchangLunarMonthSystem } from "./panchang-lunar-month.naming.research";
import { resolveSamvatsaraResearch, type SamvatsaraConvention } from "./panchang-samvatsara.research";

export const LOCAL_PANCHANG_DAY_ALGORITHM = "local-panchang-sunrise-snapshot-v1";
export const LOCAL_PANCHANG_DAY_RELEASE_STATUS = "research_only" as const;

export interface LocalPanchangDayInput {
  localDate: string;
  timeZone: string;
  latitude: number;
  longitude: number;
  elevationMeters?: number;
  heightAboveGroundMeters?: number;
  /** Opt-in because full-day transition enumeration is computationally heavier. */
  includeAllDayTransitions?: boolean;
  /** Optional source-reviewed regional table; omitted periods remain unresolved. */
  dayPeriodConvention?: PanchangDayPeriodConvention;
  /** Optional source-reviewed day/night sequence profile. */
  choghadiyaConvention?: ChoghadiyaConvention;
  /** Explicit night weekday index; required when a Choghadiya profile is supplied. */
  choghadiyaNightWeekdayIndex?: number;
  /** Explicit month convention; omitted means the month remains unnamed. */
  lunarMonthSystem?: PanchangLunarMonthSystem;
  lunarMonthNamingConvention?: LunarMonthNamingConvention;
  /** Caller-supplied cycle index; calendar-era boundary conversion is deliberately not inferred. */
  samvatsaraCycleYearIndex?: number;
  samvatsaraConvention?: SamvatsaraConvention;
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
  dayTransitions: ReturnType<typeof enumeratePanchangDayTransitionsResearch> | null;
  vara: ReturnType<typeof classifyVaraAtSunrise> | null;
  tithi: ReturnType<typeof classifyPanchangTithi> | null;
  nakshatraPada: ReturnType<typeof classifyNakshatraPada> | null;
  karana: ReturnType<typeof classifyKarana> | null;
  yoga: ReturnType<typeof classifyNityaYoga> | null;
  tithiBoundaries: ReturnType<typeof calculateTithiBoundaries> | null;
  karanaBoundaries: ReturnType<typeof calculateKaranaBoundaries> | null;
  yogaBoundaries: ReturnType<typeof calculateYogaBoundaries> | null;
  nakshatraBoundaries: ReturnType<typeof calculateNakshatraBoundaries> | null;
  daytimeMuhurta: ReturnType<typeof calculateDaytimeMuhurtaIntervals> | null;
  dayPeriods: ReturnType<typeof resolvePanchangDayPeriodsResearch> | null;
  horaPeriods: ReturnType<typeof calculateHoraPeriods> | null;
  choghadiya: ReturnType<typeof calculateChoghadiya> | null;
  choghadiyaProfile: ReturnType<typeof resolveChoghadiyaResearch> | null;
  lunarMonth: ReturnType<typeof calculatePanchangLunationResearch> | null;
  namedLunarMonth: ReturnType<typeof resolvePanchangLunarMonthNamingResearch> | null;
  samvatsara: ReturnType<typeof resolveSamvatsaraResearch> | null;
  limitations: string[];
}

/**
 * Research-only local Panchang snapshot evaluated at local sunrise.
 * This is a composition layer, not a complete daily Panchang: lunar month
 * naming and regional observances are not resolved here. Adjacent transition
 * boundaries for Tithi, Karana, Yoga and Nakshatra are included as research data.
 */
export function calculateLocalPanchangDayPreview(
  input: LocalPanchangDayInput,
): LocalPanchangDayPreview {
  if (!input || typeof input !== "object") throw new TypeError("Local Panchang input is required.");
  if (input.includeAllDayTransitions !== undefined && typeof input.includeAllDayTransitions !== "boolean") {
    throw new TypeError("includeAllDayTransitions must be a boolean.");
  }
  if (input.choghadiyaConvention !== undefined && input.choghadiyaNightWeekdayIndex === undefined) {
    throw new TypeError("An explicit Choghadiya nightWeekdayIndex is required with a profile.");
  }
  if (input.choghadiyaNightWeekdayIndex !== undefined &&
      (!Number.isInteger(input.choghadiyaNightWeekdayIndex) ||
       input.choghadiyaNightWeekdayIndex < 0 || input.choghadiyaNightWeekdayIndex > 6)) {
    throw new RangeError("Choghadiya nightWeekdayIndex must be Sunday=0 through Saturday=6.");
  }
  if (input.choghadiyaConvention === undefined && input.choghadiyaNightWeekdayIndex !== undefined) {
    throw new TypeError("choghadiyaNightWeekdayIndex requires a Choghadiya convention.");
  }
  if ((input.lunarMonthSystem !== undefined && !input.lunarMonthNamingConvention) ||
      (input.lunarMonthSystem === undefined && input.lunarMonthNamingConvention)) {
    throw new TypeError("lunarMonthSystem and lunarMonthNamingConvention must be supplied together.");
  }
  if (input.lunarMonthSystem !== undefined &&
      input.lunarMonthSystem !== "amanta" && input.lunarMonthSystem !== "purnimanta") {
    throw new RangeError("lunarMonthSystem must be amanta or purnimanta.");
  }
  if ((input.samvatsaraCycleYearIndex !== undefined && !input.samvatsaraConvention) ||
      (input.samvatsaraCycleYearIndex === undefined && input.samvatsaraConvention)) {
    throw new TypeError("samvatsaraCycleYearIndex and samvatsaraConvention must be supplied together.");
  }
  if (input.samvatsaraCycleYearIndex !== undefined &&
      (!Number.isInteger(input.samvatsaraCycleYearIndex) ||
       input.samvatsaraCycleYearIndex < 1 || input.samvatsaraCycleYearIndex > 60)) {
    throw new RangeError("samvatsaraCycleYearIndex must be an integer from 1 through 60.");
  }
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
import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLocalMoonEvents } from "./local-moon-events";
import { calculateLocalSunrise } from "./local-sunrise";
import { calculateLocalSunset } from "./local-sunset";
import { classifyKarana, classifyNityaYoga, classifyNakshatraPada, classifyPanchangTithi } from "./panchang-classifiers";
import { calculateTithiBoundaries } from "./panchang-tithi-boundaries";
import { calculateKaranaBoundaries } from "./panchang-karana-boundaries";
import { calculateYogaBoundaries } from "./panchang-yoga-boundaries";
import { classifyVaraAtSunrise } from "./panchang-vara";
import { calculateNakshatraBoundaries } from "./panchang-nakshatra-boundaries";
import { calculateDaytimeMuhurtaIntervals } from "./daytime-muhurta-intervals.research";
import { calculateHoraPeriods } from "./hora-periods.research";
import { calculateChoghadiya } from "./choghadiya-periods.research";
import { calculatePanchangLunationResearch } from "./panchang-lunation.research";
import { enumeratePanchangDayTransitionsResearch } from "./panchang-day-transition-enumerator.research";
import { resolvePanchangDayPeriodsResearch, type PanchangDayPeriodConvention } from "./panchang-daylight-segments.research";
import { resolveChoghadiyaResearch, type ChoghadiyaConvention } from "./panchang-choghadiya.research";
import { resolvePanchangLunarMonthNamingResearch, type LunarMonthNamingConvention } from "./panchang-lunar-month.naming.research";
import type { PanchangLunarMonthSystem } from "./panchang-lunar-month.naming.research";
import { resolveSamvatsaraResearch, type SamvatsaraConvention } from "./panchang-samvatsara.research";

export const LOCAL_PANCHANG_DAY_ALGORITHM = "local-panchang-sunrise-snapshot-v1";
export const LOCAL_PANCHANG_DAY_RELEASE_STATUS = "research_only" as const;

export interface LocalPanchangDayInput {
  localDate: string;
  timeZone: string;
  latitude: number;
  longitude: number;
  elevationMeters?: number;
  heightAboveGroundMeters?: number;
  /** Opt-in because full-day transition enumeration is computationally heavier. */
  includeAllDayTransitions?: boolean;
  /** Optional source-reviewed regional table; omitted periods remain unresolved. */
  dayPeriodConvention?: PanchangDayPeriodConvention;
  /** Optional source-reviewed day/night sequence profile. */
  choghadiyaConvention?: ChoghadiyaConvention;
  /** Explicit night weekday index; required when a Choghadiya profile is supplied. */
  choghadiyaNightWeekdayIndex?: number;
  /** Explicit month convention; omitted means the month remains unnamed. */
  lunarMonthSystem?: PanchangLunarMonthSystem;
  lunarMonthNamingConvention?: LunarMonthNamingConvention;
  /** Caller-supplied cycle index; calendar-era boundary conversion is deliberately not inferred. */
  samvatsaraCycleYearIndex?: number;
  samvatsaraConvention?: SamvatsaraConvention;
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
  dayTransitions: ReturnType<typeof enumeratePanchangDayTransitionsResearch> | null;
  vara: ReturnType<typeof classifyVaraAtSunrise> | null;
  tithi: ReturnType<typeof classifyPanchangTithi> | null;
  nakshatraPada: ReturnType<typeof classifyNakshatraPada> | null;
  karana: ReturnType<typeof classifyKarana> | null;
  yoga: ReturnType<typeof classifyNityaYoga> | null;
  tithiBoundaries: ReturnType<typeof calculateTithiBoundaries> | null;
  karanaBoundaries: ReturnType<typeof calculateKaranaBoundaries> | null;
  yogaBoundaries: ReturnType<typeof calculateYogaBoundaries> | null;
  nakshatraBoundaries: ReturnType<typeof calculateNakshatraBoundaries> | null;
  daytimeMuhurta: ReturnType<typeof calculateDaytimeMuhurtaIntervals> | null;
  dayPeriods: ReturnType<typeof resolvePanchangDayPeriodsResearch> | null;
  horaPeriods: ReturnType<typeof calculateHoraPeriods> | null;
  choghadiya: ReturnType<typeof calculateChoghadiya> | null;
  choghadiyaProfile: ReturnType<typeof resolveChoghadiyaResearch> | null;
  lunarMonth: ReturnType<typeof calculatePanchangLunationResearch> | null;
  namedLunarMonth: ReturnType<typeof resolvePanchangLunarMonthNamingResearch> | null;
  samvatsara: ReturnType<typeof resolveSamvatsaraResearch> | null;
  limitations: string[];
}

/**
 * Research-only local Panchang snapshot evaluated at local sunrise.
 * This is a composition layer, not a complete daily Panchang: lunar month
 * naming and regional observances are not resolved here. Adjacent transition
 * boundaries for Tithi, Karana, Yoga and Nakshatra are included as research data.
 */
export function calculateLocalPanchangDayPreview(
  input: LocalPanchangDayInput,
): LocalPanchangDayPreview {
  if (!input || typeof input !== "object") throw new TypeError("Local Panchang input is required.");
  if (input.includeAllDayTransitions !== undefined && typeof input.includeAllDayTransitions !== "boolean") {
    throw new TypeError("includeAllDayTransitions must be a boolean.");
  }
  if (input.choghadiyaConvention !== undefined && input.choghadiyaNightWeekdayIndex === undefined) {
    throw new TypeError("An explicit Choghadiya nightWeekdayIndex is required with a profile.");
  }
  if (input.choghadiyaNightWeekdayIndex !== undefined &&
      (!Number.isInteger(input.choghadiyaNightWeekdayIndex) ||
       input.choghadiyaNightWeekdayIndex < 0 || input.choghadiyaNightWeekdayIndex > 6)) {
    throw new RangeError("Choghadiya nightWeekdayIndex must be Sunday=0 through Saturday=6.");
  }
  if (input.choghadiyaConvention === undefined && input.choghadiyaNightWeekdayIndex !== undefined) {
    throw new TypeError("choghadiyaNightWeekdayIndex requires a Choghadiya convention.");
  }
  if ((input.lunarMonthSystem !== undefined && !input.lunarMonthNamingConvention) ||
      (input.lunarMonthSystem === undefined && input.lunarMonthNamingConvention)) {
    throw new TypeError("lunarMonthSystem and lunarMonthNamingConvention must be supplied together.");
  }
  if (input.lunarMonthSystem !== undefined &&
      input.lunarMonthSystem !== "amanta" && input.lunarMonthSystem !== "purnimanta") {
    throw new RangeError("lunarMonthSystem must be amanta or purnimanta.");
  }
  if ((input.samvatsaraCycleYearIndex !== undefined && !input.samvatsaraConvention) ||
      (input.samvatsaraCycleYearIndex === undefined && input.samvatsaraConvention)) {
    throw new TypeError("samvatsaraCycleYearIndex and samvatsaraConvention must be supplied together.");
  }
  if (input.samvatsaraCycleYearIndex !== undefined &&
      (!Number.isInteger(input.samvatsaraCycleYearIndex) ||
       input.samvatsaraCycleYearIndex < 1 || input.samvatsaraCycleYearIndex > 60)) {
    throw new RangeError("samvatsaraCycleYearIndex must be an integer from 1 through 60.");
  }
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
      karanaBoundaries: null,
      yogaBoundaries: null,
      nakshatraBoundaries: null,
      daytimeMuhurta: null,
      dayPeriods: null,
      horaPeriods: null,
      choghadiya: null,
      choghadiyaProfile: null,
      lunarMonth: null,
      namedLunarMonth: null,
      samvatsara: null,
      limitations: [
        "No sunrise was found on this local civil date; sunrise-based Panchang limbs are not calculated.",
        "Research-only preview; not enabled for customer-facing Panchang.",
      ],
    };
  }

  const instant = new Date(sunrise.utcInstant);
  const vara = classifyVaraAtSunrise(sunrise.utcInstant, input.timeZone);
  const dayWeekdayIndex = new Date(`${input.localDate}T00:00:00.000Z`).getUTCDay();
  const dayPeriods = sunset && input.dayPeriodConvention
    ? resolvePanchangDayPeriodsResearch({
        sunriseUtc: sunrise.utcInstant,
        sunsetUtc: sunset.utcInstant,
        weekdayIndex: dayWeekdayIndex,
        convention: input.dayPeriodConvention,
      })
    : null;
  const sun = calculateGeocentricTropicalLongitude("sun", instant);
  const moon = calculateGeocentricTropicalLongitude("moon", instant);
  const elongation = ((moon.longitudeDegrees - sun.longitudeDegrees) % 360 + 360) % 360;
  const tithi = classifyPanchangTithi(elongation);
  const nakshatraPada = classifyNakshatraPada(moon.longitudeDegrees, instant);
  const karana = classifyKarana(elongation);
  const yoga = classifyNityaYoga(sun.longitudeDegrees, moon.longitudeDegrees, instant);
  const tithiBoundaries = calculateTithiBoundaries(instant, input.timeZone);
  const karanaBoundaries = calculateKaranaBoundaries(instant, input.timeZone);
  const yogaBoundaries = calculateYogaBoundaries(instant, input.timeZone);
  const nakshatraBoundaries = calculateNakshatraBoundaries(instant, input.timeZone);
  const daytimeMuhurta = sunset
    ? calculateDaytimeMuhurtaIntervals(sunrise.utcInstant, sunset.utcInstant, input.timeZone)
    : null;
  const [year, month, day] = input.localDate.split("-").map(Number);
  const nextLocalDate = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
  const nextSunrise = calculateLocalSunrise({ ...observer, localDate: nextLocalDate });
  const dayTransitions = input.includeAllDayTransitions && nextSunrise
    ? enumeratePanchangDayTransitionsResearch({
        startUtc: sunrise.utcInstant,
        endUtc: nextSunrise.utcInstant,
        timeZone: input.timeZone,
      })
    : null;
  const choghadiyaProfile = sunset && nextSunrise && input.choghadiyaConvention
    ? resolveChoghadiyaResearch({
        sunriseUtc: sunrise.utcInstant,
        sunsetUtc: sunset.utcInstant,
        nextSunriseUtc: nextSunrise?.utcInstant ?? "",
        dayWeekdayIndex,
        nightWeekdayIndex: input.choghadiyaNightWeekdayIndex as number,
        convention: input.choghadiyaConvention,
      })
    : null;

  const horaPeriods = sunset && nextSunrise
    ? calculateHoraPeriods(sunrise.utcInstant, sunset.utcInstant, nextSunrise.utcInstant, input.timeZone)
    : null;
  const choghadiya = sunset && nextSunrise
    ? calculateChoghadiya(sunrise.utcInstant, sunset.utcInstant, nextSunrise.utcInstant, input.timeZone)
    : null;
  const lunarMonth = calculatePanchangLunationResearch(instant, input.timeZone);
  const namedLunarMonth = input.lunarMonthSystem && input.lunarMonthNamingConvention
    ? resolvePanchangLunarMonthNamingResearch({
        monthSystem: input.lunarMonthSystem,
        fullMoonSolarSignIndex: lunarMonth.fullMoonSolarSignIndex,
        solarIngressCount: lunarMonth.solarIngresses.length,
        solarIngressSignIndices: lunarMonth.solarIngresses.map((ingress) => ingress.toSign - 1),
        convention: input.lunarMonthNamingConvention,
      })
    : null;

  if ((input.samvatsaraCycleYearIndex !== undefined && !input.samvatsaraConvention) ||
      (input.samvatsaraCycleYearIndex === undefined && input.samvatsaraConvention)) {
    throw new TypeError("samvatsaraCycleYearIndex and samvatsaraConvention must be supplied together.");
  }
  const samvatsara = input.samvatsaraCycleYearIndex !== undefined && input.samvatsaraConvention
    ? resolveSamvatsaraResearch({
        cycleYearIndex: input.samvatsaraCycleYearIndex,
        convention: input.samvatsaraConvention,
      })
    : null;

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
    dayTransitions,
    vara,
    tithi,
    nakshatraPada,
    karana,
    yoga,
    tithiBoundaries,
    karanaBoundaries,
    yogaBoundaries,
    nakshatraBoundaries,
    daytimeMuhurta,
    dayPeriods,
    horaPeriods,
    choghadiya,
    choghadiyaProfile,
    lunarMonth,
    namedLunarMonth,
    samvatsara,
    limitations: [
      "Tithi, Nakshatra, Karana and Yoga are evaluated at local sunrise; adjacent transition boundaries for all four limbs are research estimates.",
      "Yoga uses the preliminary linearized Lahiri ayanamsha and requires independent ephemeris and tradition validation.",
      "Lunar month boundary, full-moon solar sign and solar-ingress research are included; a named month is returned only when an explicit Amanta/Purnimanta convention is supplied. Samvatsara is returned only with an explicit caller-supplied 60-year cycle index and convention; era/year-boundary conversion, festivals, vrat and auspicious muhurta are not completed; daytime Rahu Kaal, Yamaganda and Gulika require an explicitly supplied regional day-period convention, while planetary Hora and Choghadiya use separate research-only conventions.",
      "Moonrise/Moonset horizon convention requires independent validation against authoritative local references.",
      "Research-only local-location Panchang; not a Rashtriya Panchang profile.",
    ],
  };
}
