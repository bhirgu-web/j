/**
 * Resolves local civil midnight boundaries through IANA timezone rules.
 * Rejects skipped or ambiguous midnights rather than silently guessing.
 */
export interface ResolvedLocalCivilDay {
  localDate: string;
  nextLocalDate: string;
  timeZone: string;
  startUtc: string;
  endUtc: string;
  durationHours: number;
}

function utcCalendarDate(year: number, monthIndex: number, day: number): Date {
  // Date.UTC treats years 0..99 as 1900..1999; setUTCFullYear preserves ISO years.
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, monthIndex, day);
  return date;
}

function parseDate(value: string): { year: number; month: number; day: number } {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError("localDate must use YYYY-MM-DD.");
  }
  const [year, month, day] = value.split("-").map(Number);
  const check = utcCalendarDate(year, month - 1, day);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new TypeError("localDate must be a real calendar date.");
  }
  return { year, month, day };
}

function formatParts(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return {
    year: Number(part("year")), month: Number(part("month")), day: Number(part("day")),
    hour: Number(part("hour")), minute: Number(part("minute")), second: Number(part("second")),
  };
}

function resolveUniqueMidnight(localDate: string, timeZone: string): Date {
  const { year, month, day } = parseDate(localDate);
  const nominalUtc = utcCalendarDate(year, month - 1, day).getTime();
  const offsets = new Set<number>();
  // Sample offsets around the target date so DST/offset changes near midnight
  // are considered without assuming the offset from the current date.
  for (let hours = -36; hours <= 36; hours += 3) {
    const sample = new Date(nominalUtc + hours * 3_600_000);
    const local = formatParts(sample, timeZone);
    const representedAsUtcDate = utcCalendarDate(local.year, local.month - 1, local.day);
    representedAsUtcDate.setUTCHours(local.hour, local.minute, local.second, 0);
    const representedAsUtc = representedAsUtcDate.getTime();
    offsets.add(representedAsUtc - sample.getTime());
  }
  const candidates = new Map<number, Date>();
  for (const offset of offsets) {
    const candidateMs = nominalUtc - offset;
    const local = formatParts(new Date(candidateMs), timeZone);
    if (local.year === year && local.month === month && local.day === day &&
        local.hour === 0 && local.minute === 0 && local.second === 0) {
      candidates.set(candidateMs, new Date(candidateMs));
    }
  }
  if (candidates.size === 0) {
    throw new RangeError("Local midnight does not exist for " + localDate + " in " + timeZone + ".");
  }
  if (candidates.size > 1) {
    throw new RangeError("Local midnight is ambiguous for " + localDate + " in " + timeZone + ".");
  }
  return [...candidates.values()][0];
}

export function resolveLocalCivilDayUtc(localDate: string, timeZone: string): ResolvedLocalCivilDay {
  const parsed = parseDate(localDate);
  if (typeof timeZone !== "string" || !timeZone.trim() || timeZone.length > 128) {
    throw new TypeError("A bounded IANA timezone is required.");
  }
  // Validate the timezone before resolving either boundary.
  new Intl.DateTimeFormat("en", { timeZone }).format(new Date());
  const nextLocalDate = utcCalendarDate(parsed.year, parsed.month - 1, parsed.day + 1)
    .toISOString().slice(0, 10);
  const start = resolveUniqueMidnight(localDate, timeZone);
  const end = resolveUniqueMidnight(nextLocalDate, timeZone);
  if (end <= start) throw new RangeError("Resolved local civil-day end must follow its start.");
  return {
    localDate, nextLocalDate, timeZone,
    startUtc: start.toISOString(), endUtc: end.toISOString(),
    durationHours: (end.getTime() - start.getTime()) / 3_600_000,
  };
}
