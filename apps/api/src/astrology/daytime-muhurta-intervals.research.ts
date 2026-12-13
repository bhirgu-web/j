export const DAYTIME_MUHURTA_ALGORITHM = "sunrise-to-sunset-eight-part-v1";
export const DAYTIME_MUHURTA_RELEASE_STATUS = "research_only" as const;
export const DAYTIME_MUHURTA_CONVENTION = "weekday-indexed-eight-equal-daylight-segments-v1";

export type DaytimeMuhurtaKind = "rahu_kaal" | "yamaganda" | "gulika";

export interface DaytimeMuhurtaInterval {
  kind: DaytimeMuhurtaKind;
  segment: number;
  startUtc: string;
  endUtc: string;
  startLocal: string;
  endLocal: string;
}

export interface DaytimeMuhurtaResult {
  releaseStatus: typeof DAYTIME_MUHURTA_RELEASE_STATUS;
  algorithm: typeof DAYTIME_MUHURTA_ALGORITHM;
  convention: typeof DAYTIME_MUHURTA_CONVENTION;
  timeZone: string;
  vara: string;
  intervals: readonly DaytimeMuhurtaInterval[];
  limitations: readonly string[];
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

// Segment numbers are one-based and apply to the daylight interval sunrise -> sunset.
const SEGMENTS: Record<DaytimeMuhurtaKind, readonly number[]> = {
  rahu_kaal: [8, 2, 7, 5, 6, 4, 3],
  yamaganda: [5, 4, 3, 2, 1, 7, 6],
  gulika: [7, 6, 5, 4, 3, 2, 1],
};

function parseCanonicalUtc(value: string, label: string): Date {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) {
    throw new TypeError(`${label} must be a canonical UTC instant.`);
  }
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day) {
    throw new TypeError(`${label} must contain a real calendar date.`);
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError(`${label} must be a valid UTC instant.`);
  return date;
}

function localClock(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(date);
}

/**
 * Research-only daytime Rahu Kaal, Yamaganda and Gulika intervals.
 * Daylight is divided into eight equal elapsed-time segments; weekday is
 * resolved at sunrise in the supplied IANA timezone. No night intervals
 * or regional sunrise/sunset convention overrides are inferred.
 */
export function calculateDaytimeMuhurtaIntervals(
  sunriseUtc: string,
  sunsetUtc: string,
  timeZone: string,
): DaytimeMuhurtaResult {
  const sunrise = parseCanonicalUtc(sunriseUtc, "sunriseUtc");
  const sunset = parseCanonicalUtc(sunsetUtc, "sunsetUtc");
  if (typeof timeZone !== "string" || !timeZone.trim()) throw new TypeError("An IANA timezone is required.");
  let vara: string;
  try {
    vara = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long" }).format(sunrise);
    // Force timezone validation even if a runtime returns a fallback label.
    localClock(sunrise, timeZone);
  } catch {
    throw new TypeError("A valid IANA timezone is required.");
  }
  const weekdayIndex = WEEKDAY_NAMES.indexOf(vara as (typeof WEEKDAY_NAMES)[number]);
  if (weekdayIndex < 0) throw new RangeError("Unable to resolve weekday at local sunrise.");
  const daylightMs = sunset.getTime() - sunrise.getTime();
  if (daylightMs <= 0 || daylightMs > 24 * 60 * 60 * 1000) {
    throw new RangeError("Sunset must follow sunrise within the same daylight period.");
  }

  const kinds: DaytimeMuhurtaKind[] = ["rahu_kaal", "yamaganda", "gulika"];
  const intervals = kinds.map((kind) => {
    const segment = SEGMENTS[kind][weekdayIndex];
    const startMs = sunrise.getTime() + daylightMs * (segment - 1) / 8;
    const endMs = sunrise.getTime() + daylightMs * segment / 8;
    const start = new Date(startMs);
    const end = new Date(endMs);
    return {
      kind,
      segment,
      startUtc: start.toISOString(),
      endUtc: end.toISOString(),
      startLocal: localClock(start, timeZone),
      endLocal: localClock(end, timeZone),
    };
  });

  return {
    releaseStatus: DAYTIME_MUHURTA_RELEASE_STATUS,
    algorithm: DAYTIME_MUHURTA_ALGORITHM,
    convention: DAYTIME_MUHURTA_CONVENTION,
    timeZone,
    vara,
    intervals,
    limitations: [
      "Research-only traditional weekday segment convention; source edition and practitioner approval are not yet recorded.",
      "Uses elapsed-time eighths between the supplied sunrise and sunset; regional or lineage-specific conventions may differ.",
      "Does not calculate night-time Gulika/Yamaganda variants, Choghadiya, Hora, or auspicious muhurta.",
      "Do not present as an approved customer-facing result until source provenance and practitioner review are recorded.",
    ],
  };
}
