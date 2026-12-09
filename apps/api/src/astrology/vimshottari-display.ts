/**
 * Presentation helpers for research-only Vimshottari timelines.
 *
 * Calculations and persisted boundaries remain canonical UTC instants.
 * Convert to the birth location's IANA timezone only at the display edge.
 */
export interface VimshottariUtcPeriod {
  startUtc: string;
  endUtc: string;
}

export interface VimshottariDisplayedInstant {
  utc: string;
  timeZone: string;
  localDate: string;
  localTime: string;
  label: string;
}

function parseCanonicalUtc(value: string, field: string): number {
  if (typeof value !== "string") {
    throw new TypeError(field + " must be an ISO-8601 UTC timestamp.");
  }
  const epoch = Date.parse(value);
  if (!Number.isFinite(epoch) || new Date(epoch).toISOString() !== value) {
    throw new TypeError(field + " must be a canonical ISO-8601 timestamp ending in Z.");
  }
  return epoch;
}

/**
 * Formats one UTC boundary in the selected birth-place timezone.
 * The returned UTC value is retained so clients never need to parse the label.
 */
export function formatVimshottariInstant(
  utc: string,
  timeZone: string,
  locale = "en-IN",
): VimshottariDisplayedInstant {
  const epoch = parseCanonicalUtc(utc, "Dasha boundary");
  if (typeof timeZone !== "string" || !timeZone.trim()) {
    throw new TypeError("A birth-place IANA timezone is required.");
  }
  if (typeof locale !== "string" || !locale.trim()) {
    throw new TypeError("A valid display locale is required.");
  }

  const zone = timeZone.trim();
  let dateFormatter: Intl.DateTimeFormat;
  let timeFormatter: Intl.DateTimeFormat;
  let labelFormatter: Intl.DateTimeFormat;
  try {
    dateFormatter = new Intl.DateTimeFormat(locale, {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
    });
    timeFormatter = new Intl.DateTimeFormat(locale, {
      timeZone: zone, hour: "2-digit", minute: "2-digit", second: "2-digit",
      hourCycle: "h23",
    });
    labelFormatter = new Intl.DateTimeFormat(locale, {
      timeZone: zone, year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hourCycle: "h23", timeZoneName: "short",
    });
  } catch {
    throw new TypeError("A valid IANA timezone and display locale are required.");
  }

  const date = new Date(epoch);
  return {
    utc,
    timeZone: zone,
    localDate: dateFormatter.format(date),
    localTime: timeFormatter.format(date),
    label: labelFormatter.format(date),
  };
}

/**
 * Finds the active period using half-open intervals [start, end).
 * At an exact transition instant, the new period is active and the ending
 * period is not. Returns null when the instant is outside the supplied range.
 */
export function findActiveVimshottariPeriod<T extends VimshottariUtcPeriod>(
  periods: readonly T[],
  instantUtc: string,
): T | null {
  const instant = parseCanonicalUtc(instantUtc, "Lookup instant");
  let previousStart = Number.NEGATIVE_INFINITY;
  let previousEnd = Number.NEGATIVE_INFINITY;

  for (const period of periods) {
    const start = parseCanonicalUtc(period.startUtc, "Period start");
    const end = parseCanonicalUtc(period.endUtc, "Period end");
    if (end <= start) {
      throw new RangeError("Every Dasha period must end after it starts.");
    }
    if (start < previousStart || start < previousEnd) {
      throw new RangeError("Dasha periods must be ordered and non-overlapping.");
    }
    previousStart = start;
    previousEnd = end;
  }

  return periods.find((period) =>
    parseCanonicalUtc(period.startUtc, "Period start") <= instant &&
    instant < parseCanonicalUtc(period.endUtc, "Period end")
  ) ?? null;
}
