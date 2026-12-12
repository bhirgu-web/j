const VARA = [
  { ordinal: 1, name: "Sunday", nameHi: "रविवार", ruler: "Sun", rulerHi: "सूर्य" },
  { ordinal: 2, name: "Monday", nameHi: "सोमवार", ruler: "Moon", rulerHi: "चन्द्र" },
  { ordinal: 3, name: "Tuesday", nameHi: "मंगलवार", ruler: "Mars", rulerHi: "मंगल" },
  { ordinal: 4, name: "Wednesday", nameHi: "बुधवार", ruler: "Mercury", rulerHi: "बुध" },
  { ordinal: 5, name: "Thursday", nameHi: "गुरुवार", ruler: "Jupiter", rulerHi: "गुरु" },
  { ordinal: 6, name: "Friday", nameHi: "शुक्रवार", ruler: "Venus", rulerHi: "शुक्र" },
  { ordinal: 7, name: "Saturday", nameHi: "शनिवार", ruler: "Saturn", rulerHi: "शनि" },
] as const;

export type VaraClassification = (typeof VARA)[number];

/**
 * Resolves Vara from the local weekday containing the supplied sunrise instant.
 * This is explicitly sunrise-based, not a UTC-date or midnight-based weekday.
 */
export function classifyVaraAtSunrise(
  sunriseUtc: string,
  timeZone: string,
): VaraClassification {
  if (typeof sunriseUtc !== "string" || !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?Z$/.test(sunriseUtc)) {
    throw new TypeError("A canonical UTC sunrise instant is required.");
  }
  const instant = new Date(sunriseUtc);
  if (!Number.isFinite(instant.getTime())) throw new TypeError("A valid sunrise instant is required.");
  if (typeof timeZone !== "string" || !timeZone.trim()) throw new TypeError("An IANA timezone is required.");
  let weekday: string;
  try {
    weekday = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long" }).format(instant);
  } catch {
    throw new TypeError("A valid IANA timezone is required.");
  }
  const result = VARA.find((item) => item.name === weekday);
  if (!result) throw new RangeError("Unable to resolve Vara for the sunrise instant.");
  return result;
}
