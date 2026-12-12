import * as Astronomy from "astronomy-engine";

export const LOCAL_SUNSET_ALGORITHM = "astronomy-engine-search-sunset-v1";

export interface LocalSunsetInput {
  localDate: string;
  timeZone: string;
  latitude: number;
  longitude: number;
  elevationMeters?: number;
  heightAboveGroundMeters?: number;
}

export interface LocalSunsetResult {
  localDate: string;
  timeZone: string;
  utcInstant: string;
  localTime: string;
  algorithm: typeof LOCAL_SUNSET_ALGORITHM;
  convention: "apparent_sun_upper_limb_with_standard_refraction";
}

function zonedParts(instant: Date, timeZone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone, calendar: "gregory", numberingSystem: "latn",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  return Object.fromEntries(parts.filter(p => p.type !== "literal").map(p => [p.type, Number(p.value)]));
}

function localMidnightUtc(localDate: string, timeZone: string): Date {
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(localDate);
  if (!match) throw new TypeError("localDate must use YYYY-MM-DD format.");
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const target = Date.UTC(year, month - 1, day);
  const check = new Date(target);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new TypeError("localDate is not a valid calendar date.");
  }
  const offsets = new Set<number>();
  for (let delta = -36; delta <= 36; delta += 3) {
    const sample = target + delta * 3_600_000, p = zonedParts(new Date(sample), timeZone);
    offsets.add(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - sample);
  }
  const candidates = new Set<number>();
  for (const offset of offsets) {
    const candidate = target - offset, p = zonedParts(new Date(candidate), timeZone);
    if (p.year === year && p.month === month && p.day === day && p.hour === 0 && p.minute === 0 && p.second === 0) candidates.add(candidate);
  }
  if (!candidates.size) throw new RangeError("Local midnight does not exist in the requested timezone/date.");
  if (candidates.size > 1) throw new RangeError("Local midnight is ambiguous in the requested timezone/date.");
  return new Date([...candidates][0]);
}

export function calculateLocalSunset(input: LocalSunsetInput): LocalSunsetResult | null {
  if (!input || typeof input !== "object") throw new TypeError("Sunset input is required.");
  if (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) throw new TypeError("Latitude must be between -90 and 90 degrees.");
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) throw new TypeError("Longitude must be between -180 and 180 degrees.");
  const elevation = input.elevationMeters ?? 0, height = input.heightAboveGroundMeters ?? 0;
  if (!Number.isFinite(elevation) || elevation < -500 || elevation > 10000) throw new TypeError("Elevation must be between -500 and 10000 metres.");
  if (!Number.isFinite(height) || height < 0 || height > 10000 || elevation - height < -500) throw new TypeError("Invalid observer height above ground.");
  const start = localMidnightUtc(input.localDate, input.timeZone);
  const observer = new Astronomy.Observer(input.latitude, input.longitude, elevation);
  const sunset = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, -1, start, 1.1, height);
  if (!sunset) return null;
  const instant = sunset.date;
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) throw new Error("Astronomy Engine returned an invalid sunset instant.");
  const p = zonedParts(instant, input.timeZone);
  const eventDate = [p.year, p.month, p.day].map((v, i) => String(v).padStart(i === 0 ? 4 : 2, "0")).join("-");
  if (eventDate !== input.localDate) return null;
  return {
    localDate: input.localDate, timeZone: input.timeZone, utcInstant: instant.toISOString(),
    localTime: [p.hour, p.minute, p.second].map(v => String(v).padStart(2, "0")).join(":"),
    algorithm: LOCAL_SUNSET_ALGORITHM,
    convention: "apparent_sun_upper_limb_with_standard_refraction",
  };
}
