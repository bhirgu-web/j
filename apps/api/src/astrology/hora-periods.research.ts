export const HORA_ALGORITHM = "chaldean-planetary-hours-variable-day-night-v1";
export const HORA_RELEASE_STATUS = "research_only" as const;
export const HORA_CONVENTION = "sunrise-to-sunset-and-sunset-to-next-sunrise-twelve-each-v1";

export type HoraPlanet = "Saturn" | "Jupiter" | "Mars" | "Sun" | "Venus" | "Mercury" | "Moon";
export interface HoraPeriod {
  ordinal: number;
  period: "day" | "night";
  planet: HoraPlanet;
  startUtc: string;
  endUtc: string;
  startLocal: string;
  endLocal: string;
}
export interface HoraResult {
  releaseStatus: typeof HORA_RELEASE_STATUS;
  algorithm: typeof HORA_ALGORITHM;
  convention: typeof HORA_CONVENTION;
  vara: string;
  timeZone: string;
  periods: readonly HoraPeriod[];
  limitations: readonly string[];
}

const WEEKDAY_LORD: readonly HoraPlanet[] = [
  "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
];
const CHALDEAN_ORDER: readonly HoraPlanet[] = [
  "Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon",
];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

function parseUtc(value: string, label: string): Date {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) {
    throw new TypeError(`${label} must be a canonical UTC instant.`);
  }
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day) {
    throw new TypeError(`${label} must contain a real calendar date.`);
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError(`${label} must be valid.`);
  return date;
}
function localTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(date);
}

/** Calculates variable planetary hours: twelve daylight and twelve night-time periods. */
export function calculateHoraPeriods(
  sunriseUtc: string,
  sunsetUtc: string,
  nextSunriseUtc: string,
  timeZone: string,
): HoraResult {
  const sunrise = parseUtc(sunriseUtc, "sunriseUtc");
  const sunset = parseUtc(sunsetUtc, "sunsetUtc");
  const nextSunrise = parseUtc(nextSunriseUtc, "nextSunriseUtc");
  if (typeof timeZone !== "string" || !timeZone.trim()) throw new TypeError("An IANA timezone is required.");
  let vara: string;
  try {
    vara = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long" }).format(sunrise);
    localTime(sunrise, timeZone);
  } catch {
    throw new TypeError("A valid IANA timezone is required.");
  }
  const weekday = WEEKDAYS.indexOf(vara as (typeof WEEKDAYS)[number]);
  if (weekday < 0) throw new RangeError("Unable to resolve weekday at sunrise.");
  if (!(sunrise.getTime() < sunset.getTime() && sunset.getTime() < nextSunrise.getTime())) {
    throw new RangeError("Expected sunrise < sunset < next sunrise.");
  }
  if (nextSunrise.getTime() - sunrise.getTime() > 30 * 60 * 60 * 1000) {
    throw new RangeError("Sunrise-to-next-sunrise interval exceeds supported limit.");
  }

  let planetIndex = CHALDEAN_ORDER.indexOf(WEEKDAY_LORD[weekday]);
  const periods: HoraPeriod[] = [];
  const spans = [
    { period: "day" as const, start: sunrise.getTime(), end: sunset.getTime() },
    { period: "night" as const, start: sunset.getTime(), end: nextSunrise.getTime() },
  ];
  for (const span of spans) {
    for (let index = 0; index < 12; index += 1) {
      const start = new Date(span.start + (span.end - span.start) * index / 12);
      const end = new Date(span.start + (span.end - span.start) * (index + 1) / 12);
      periods.push({
        ordinal: periods.length + 1,
        period: span.period,
        planet: CHALDEAN_ORDER[planetIndex],
        startUtc: start.toISOString(),
        endUtc: end.toISOString(),
        startLocal: localTime(start, timeZone),
        endLocal: localTime(end, timeZone),
      });
      planetIndex = (planetIndex + 1) % CHALDEAN_ORDER.length;
    }
  }
  return {
    releaseStatus: HORA_RELEASE_STATUS,
    algorithm: HORA_ALGORITHM,
    convention: HORA_CONVENTION,
    vara,
    timeZone,
    periods,
    limitations: [
      "Research-only Chaldean planetary-hour convention; source edition and practitioner approval are not yet recorded.",
      "Day and night are each divided into twelve variable-duration periods; fixed 60-minute hours are not used.",
      "Uses the local weekday at sunrise and continues the planetary sequence through the night.",
      "Does not calculate hora bala, activity suitability, or a complete muhurta verdict.",
      "High-latitude and unusual civil-time transitions require separate convention review.",
    ],
  };
}
