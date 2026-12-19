import * as Astronomy from "astronomy-engine";

export const SUNRISE_ALGORITHM = "astronomy-engine-search-rise-set-v1";

export interface LocalSunriseInput {
  localDate: string;
  timeZone: string;
  latitude: number;
  longitude: number;
  /** Observer elevation above mean sea level, in metres. */
  elevationMeters?: number;
  /** Observer height above the local ground, used for horizon dip. */
  heightAboveGroundMeters?: number;
}

export interface LocalSunriseResult {
  localDate: string;
  timeZone: string;
  utcInstant: string;
  localTime: string;
  algorithm: typeof SUNRISE_ALGORITHM;
  convention: "apparent_sun_upper_limb_with_standard_refraction";
}

/** Extracts Gregorian wall-clock parts in an IANA timezone. */
function zonedParts(instant: Date, timeZone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  return Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]),
  );
}

/** Converts local midnight to UTC without assuming a fixed UTC offset or ignoring DST. */
function localMidnightUtc(localDate: string, timeZone: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!match) throw new TypeError("localDate must use YYYY-MM-DD format.");
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (year < 1) {
    throw new TypeError("localDate is not a valid calendar date.");
  }
  // Date.UTC treats years 0–99 as 1900–1999. Use setUTCFullYear so
  // proleptic Gregorian dates in the supported four-digit range stay exact.
  const check = new Date(0);
  check.setUTCFullYear(year, month - 1, day);
  check.setUTCHours(0, 0, 0, 0);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new TypeError("localDate is not a valid calendar date.");
  }
  const target = check.getTime();

  // Discover offsets around the target wall date, then resolve every UTC instant
  // that maps back to local 00:00. This distinguishes unique, missing and repeated
  // midnights instead of silently choosing one side of a DST fold.
  const offsets = new Set<number>();
  for (let delta = -36; delta <= 36; delta += 3) {
    const sample = target + delta * 60 * 60 * 1000;
    const parts = zonedParts(new Date(sample), timeZone);
    // Keep the same proleptic-Gregorian year semantics here too:
    // Date.UTC remaps years 0–99 to 1900–1999, corrupting historical offsets.
    const represented = new Date(0);
    represented.setUTCFullYear(parts.year, parts.month - 1, parts.day);
    represented.setUTCHours(parts.hour, parts.minute, parts.second, 0);
    const representedAsUtc = represented.getTime();
    offsets.add(representedAsUtc - sample);
  }

  const candidates = new Set<number>();
  for (const offset of offsets) {
    const candidate = target - offset;
    const parts = zonedParts(new Date(candidate), timeZone);
    if (
      parts.year === year && parts.month === month && parts.day === day &&
      parts.hour === 0 && parts.minute === 0 && parts.second === 0
    ) {
      candidates.add(candidate);
    }
  }
  if (candidates.size === 0) {
    throw new RangeError("Local midnight does not exist in the requested timezone/date.");
  }
  if (candidates.size > 1) {
    throw new RangeError("Local midnight is ambiguous in the requested timezone/date.");
  }
  return new Date([...candidates][0]);
}

function formatLocalTime(instant: Date, timeZone: string): string {
  const parts = zonedParts(instant, timeZone);
  return [parts.hour, parts.minute, parts.second].map((value) => String(value).padStart(2, "0")).join(":");
}

/** Shared validation for both apparent solar-event calculations. */
function validateLocalSolarEventInput(input: LocalSunriseInput): {
  elevationMeters: number;
  heightAboveGroundMeters: number;
} {
  if (!input || typeof input !== "object") throw new TypeError("Solar event input is required.");
  if (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) {
    throw new TypeError("Latitude must be between -90 and 90 degrees.");
  }
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    throw new TypeError("Longitude must be between -180 and 180 degrees.");
  }
  const elevationMeters = input.elevationMeters ?? 0;
  if (!Number.isFinite(elevationMeters) || elevationMeters < -500 || elevationMeters > 10000) {
    throw new TypeError("Elevation must be between -500 and 10000 metres.");
  }
  const heightAboveGroundMeters = input.heightAboveGroundMeters ?? 0;
  if (!Number.isFinite(heightAboveGroundMeters) || heightAboveGroundMeters < 0 || heightAboveGroundMeters > 10000) {
    throw new TypeError("Height above ground must be between 0 and 10000 metres.");
  }
  if (elevationMeters - heightAboveGroundMeters < -500) {
    throw new TypeError("Observer height above ground cannot place the local ground below -500 metres mean sea level.");
  }
  return { elevationMeters, heightAboveGroundMeters };
}

/**
 * Finds the first apparent sunrise on a local civil date.
 * Astronomy Engine accounts for the Sun's apparent radius and standard refraction.
 * A null result is returned when no sunrise occurs on that local date.
 * `elevationMeters` is height above sea level; `heightAboveGroundMeters`
 * separately models horizon dip for an observer above the local ground.
 */
export function calculateLocalSunrise(input: LocalSunriseInput): LocalSunriseResult | null {
  const { elevationMeters, heightAboveGroundMeters } = validateLocalSolarEventInput(input);
  const start = localMidnightUtc(input.localDate, input.timeZone);
  const observer = new Astronomy.Observer(input.latitude, input.longitude, elevationMeters);
  // The JavaScript/TypeScript API uses +1 for rise and -1 for set.
  const sunrise = Astronomy.SearchRiseSet(
    Astronomy.Body.Sun,
    observer,
    1,
    start,
    1.1,
    heightAboveGroundMeters,
  );
  if (!sunrise) return null;

  const instant = sunrise.date;
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new Error("Astronomy Engine returned an invalid sunrise instant.");
  }
  const local = zonedParts(instant, input.timeZone);
  const resultDate = [local.year, local.month, local.day]
    .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, "0"))
    .join("-");
  if (resultDate !== input.localDate) return null;

  return {
    localDate: input.localDate,
    timeZone: input.timeZone,
    utcInstant: instant.toISOString(),
    localTime: formatLocalTime(instant, input.timeZone),
    algorithm: SUNRISE_ALGORITHM,
    convention: "apparent_sun_upper_limb_with_standard_refraction",
  };
}


export interface LocalSunsetResult extends LocalSunriseResult {
  convention: "apparent_sun_upper_limb_with_standard_refraction";
}

/**
 * Finds the first apparent sunset on a local civil date.
 * Returns null when no sunset occurs on that date. Uses the same observer,
 * horizon dip, refraction and IANA local-date checks as the sunrise routine.
 */
export function calculateLocalSunset(input: LocalSunriseInput): LocalSunsetResult | null {
  if (!input || typeof input !== "object") throw new TypeError("Sunset input is required.");
  const { elevationMeters, heightAboveGroundMeters } = validateLocalSolarEventInput(input);
  const start = localMidnightUtc(input.localDate, input.timeZone);
  const observer = new Astronomy.Observer(input.latitude, input.longitude, elevationMeters);
  const sunset = Astronomy.SearchRiseSet(
    Astronomy.Body.Sun,
    observer,
    -1,
    start,
    1.1,
    heightAboveGroundMeters,
  );
  if (!sunset) return null;

  const instant = sunset.date;
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new Error("Astronomy Engine returned an invalid sunset instant.");
  }
  const local = zonedParts(instant, input.timeZone);
  const resultDate = [local.year, local.month, local.day]
    .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, "0"))
    .join("-");
  if (resultDate !== input.localDate) return null;

  return {
    localDate: input.localDate,
    timeZone: input.timeZone,
    utcInstant: instant.toISOString(),
    localTime: formatLocalTime(instant, input.timeZone),
    algorithm: SUNRISE_ALGORITHM,
    convention: "apparent_sun_upper_limb_with_standard_refraction",
  };
}
