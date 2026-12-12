export const CHOGHADIYA_ALGORITHM = "traditional-weekday-day-night-eight-segments-research-v1";
export const CHOGHADIYA_RELEASE_STATUS = "research_only" as const;
export type ChoghadiyaName = "Amrit" | "Shubh" | "Labh" | "Char" | "Rog" | "Kaal" | "Udveg";
export interface ChoghadiyaInterval {
  ordinal: number;
  period: "day" | "night";
  name: ChoghadiyaName;
  nameHi: string;
  startUtc: string;
  endUtc: string;
  startLocal: string;
  endLocal: string;
}
export interface ChoghadiyaResult {
  releaseStatus: typeof CHOGHADIYA_RELEASE_STATUS;
  algorithm: typeof CHOGHADIYA_ALGORITHM;
  vara: string;
  timeZone: string;
  intervals: readonly ChoghadiyaInterval[];
  limitations: readonly string[];
}
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const NAMES: Record<ChoghadiyaName, string> = {
  Amrit: "अमृत", Shubh: "शुभ", Labh: "लाभ", Char: "चर",
  Rog: "रोग", Kaal: "काल", Udveg: "उद्वेग",
};
// Named traditional weekday sequence profile. Regional variants require separate profiles.
const DAY: readonly (readonly ChoghadiyaName[])[] = [
  ["Udveg", "Char", "Labh", "Amrit", "Kaal", "Shubh", "Rog", "Udveg"],
  ["Amrit", "Kaal", "Shubh", "Rog", "Udveg", "Char", "Labh", "Amrit"],
  ["Rog", "Udveg", "Char", "Labh", "Amrit", "Kaal", "Shubh", "Rog"],
  ["Labh", "Amrit", "Kaal", "Shubh", "Rog", "Udveg", "Char", "Labh"],
  ["Shubh", "Rog", "Udveg", "Char", "Labh", "Amrit", "Kaal", "Shubh"],
  ["Char", "Labh", "Amrit", "Kaal", "Shubh", "Rog", "Udveg", "Char"],
  ["Kaal", "Shubh", "Rog", "Udveg", "Char", "Labh", "Amrit", "Kaal"],
];
const NIGHT: readonly (readonly ChoghadiyaName[])[] = [
  ["Shubh", "Amrit", "Char", "Rog", "Kaal", "Labh", "Udveg", "Shubh"],
  ["Char", "Rog", "Kaal", "Labh", "Udveg", "Shubh", "Amrit", "Char"],
  ["Kaal", "Labh", "Udveg", "Shubh", "Amrit", "Char", "Rog", "Kaal"],
  ["Udveg", "Shubh", "Amrit", "Char", "Rog", "Kaal", "Labh", "Udveg"],
  ["Amrit", "Char", "Rog", "Kaal", "Labh", "Udveg", "Shubh", "Amrit"],
  ["Rog", "Kaal", "Labh", "Udveg", "Shubh", "Amrit", "Char", "Rog"],
  ["Labh", "Udveg", "Shubh", "Amrit", "Char", "Rog", "Kaal", "Labh"],
];
function parseUtc(value: string, label: string): Date {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) {
    throw new TypeError(`${label} must be a canonical UTC instant.`);
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError(`${label} must be valid.`);
  return date;
}
function localTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(date);
}
export function calculateChoghadiya(
  sunriseUtc: string, sunsetUtc: string, nextSunriseUtc: string, timeZone: string,
): ChoghadiyaResult {
  const sunrise = parseUtc(sunriseUtc, "sunriseUtc");
  const sunset = parseUtc(sunsetUtc, "sunsetUtc");
  const nextSunrise = parseUtc(nextSunriseUtc, "nextSunriseUtc");
  if (!(sunrise < sunset && sunset < nextSunrise)) throw new RangeError("Expected sunrise < sunset < next sunrise.");
  let vara: string;
  try {
    vara = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long" }).format(sunrise);
    localTime(sunrise, timeZone);
  } catch {
    throw new TypeError("A valid IANA timezone is required.");
  }
  const weekday = WEEKDAYS.indexOf(vara as (typeof WEEKDAYS)[number]);
  if (weekday < 0) throw new RangeError("Unable to resolve weekday at sunrise.");
  const intervals: ChoghadiyaInterval[] = [];
  for (const span of [
    { period: "day" as const, start: sunrise.getTime(), end: sunset.getTime(), names: DAY[weekday] },
    { period: "night" as const, start: sunset.getTime(), end: nextSunrise.getTime(), names: NIGHT[weekday] },
  ]) {
    for (let index = 0; index < 8; index += 1) {
      const start = new Date(span.start + (span.end - span.start) * index / 8);
      const end = new Date(span.start + (span.end - span.start) * (index + 1) / 8);
      const name = span.names[index];
      intervals.push({ ordinal: intervals.length + 1, period: span.period, name, nameHi: NAMES[name],
        startUtc: start.toISOString(), endUtc: end.toISOString(),
        startLocal: localTime(start, timeZone), endLocal: localTime(end, timeZone) });
    }
  }
  return {
    releaseStatus: CHOGHADIYA_RELEASE_STATUS, algorithm: CHOGHADIYA_ALGORITHM,
    vara, timeZone, intervals,
    limitations: [
      "Research-only traditional weekday sequence profile; source edition and practitioner approval are not recorded.",
      "Day and night are each divided into eight equal elapsed-time segments between supplied solar events.",
      "Regional sequence variants, daylight-saving transitions and high-latitude conventions require review.",
      "Names are labels only; this output does not provide a personalized muhurta verdict or guarantee outcomes.",
    ],
  };
}
