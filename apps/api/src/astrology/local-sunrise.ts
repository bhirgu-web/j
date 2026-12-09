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
  const target = Date.UTC(year, month - 1, day);
  const check = new Date(target);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new TypeError("localDate is not a valid calendar date.");
  }

  // Validate timezone and iteratively solve UTC = local wall time - zone offset.
  zonedParts(new Date(target), timeZone);
  let candidate = target;
  for (let attempt = 0; attempt < 4; attempt++) {
    const parts = zonedParts(new Date(candidate), timeZone);
    const representedAsUtc = Date.UTC(
      parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second,
    );
    const next = target - (representedAsUtc - candidate);
    if (next === candidate) break;
    candidate = next;
  }
  const resolved = new Date(candidate);
  const parts = zonedParts(resolved, timeZone);
  if (
    parts.year !== year || parts.month !== month || parts.day !== day ||
    parts.hour !== 0 || parts.minute !== 0 || parts.second !== 0
  ) {
    throw new RangeError("Local midnight does not exist in the requested timezone/date.");
  }
  return resolved;
}

function formatLocalTime(instant: Date, timeZone: string): string {
  const parts = zonedParts(instant, timeZone);
  return [parts.hour, parts.minute, parts.second].map((value) => String(value).padStart(2, "0")).join(":");
}

/**
 * Finds the first apparent sunrise on a local civil date.
 * Astronomy Engine accounts for the Sun's apparent radius and standard refraction.
 * A null result is returned when no sunrise occurs on that local date.
 * `elevationMeters` is height above sea level; `heightAboveGroundMeters`
 * separately models horizon dip for an observer above the local ground.
 */
export function calculateLocalSunrise(input: LocalSunriseInput): LocalSunriseResult | null {
  if (!input || typeof input !== "object") throw new TypeError("Sunrise input is required.");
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
