/**
 * Research-only equal daylight-segment engine for Panchang time windows.
 *
 * Sunrise/sunset instants must come from the selected astronomical profile.
 * Weekday segment indices are supplied by a versioned regional convention;
 * no Rahu Kaal/Yamaganda/Gulika table is hardcoded here.
 */
export const PANCHANG_DAYLIGHT_SEGMENT_ALGORITHM = "panchang-eight-equal-daylight-segments-research-v1";
export const PANCHANG_DAYLIGHT_SEGMENT_RELEASE_STATUS = "research_only" as const;

export type PanchangDayPeriodKind = "rahu_kaal" | "yamaganda" | "gulika";

export interface PanchangDayPeriodConvention {
  conventionId: string;
  sourceReferenceIds: string[];
  /** Sunday=0 through Saturday=6; each value is a 1-based daylight segment number. */
  segmentByWeekday: Record<number, Record<PanchangDayPeriodKind, number>>;
}

export interface PanchangDayPeriodResearchInput {
  sunriseUtc: string;
  sunsetUtc: string;
  weekdayIndex: number;
  convention: PanchangDayPeriodConvention;
}

function parseUtcInstant(value: string, field: string): number {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    throw new TypeError(`${field} must be an ISO-8601 timestamp with an explicit UTC offset.`);
  }
  const datePart = value.slice(0, 10);
  const [year, month, day] = datePart.split("-").map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day) {
    throw new RangeError(`${field} must contain a real calendar date.`);
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw new RangeError(`${field} must be a valid instant.`);
  return parsed;
}

function validateConvention(convention: PanchangDayPeriodConvention): void {
  if (!convention || typeof convention.conventionId !== "string" ||
      !convention.conventionId.trim() || convention.conventionId.length > 160) {
    throw new TypeError("A bounded versioned Panchang day-period conventionId is required.");
  }
  if (!Array.isArray(convention.sourceReferenceIds) ||
      convention.sourceReferenceIds.some((id) => typeof id !== "string" || !id.trim() || id.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  const normalizedSourceIds = convention.sourceReferenceIds.map((id) => id.trim());
  if (new Set(normalizedSourceIds).size !== normalizedSourceIds.length) {
    throw new TypeError("sourceReferenceIds must be unique after trimming.");
  }
  if (!convention.segmentByWeekday || typeof convention.segmentByWeekday !== "object" ||
      Array.isArray(convention.segmentByWeekday)) {
    throw new TypeError("A weekday segment table is required.");
  }
  const weekdayKeys = Object.keys(convention.segmentByWeekday).sort();
  if (weekdayKeys.length !== 7 || weekdayKeys.some((key, index) => key !== String(index))) {
    throw new TypeError("segmentByWeekday must contain exactly weekday keys 0 through 6.");
  }
  const periodKinds = ["rahu_kaal", "yamaganda", "gulika"] as const;
  for (let weekday = 0; weekday <= 6; weekday++) {
    if (!Object.prototype.hasOwnProperty.call(convention.segmentByWeekday, weekday)) {
      throw new TypeError("Every weekday from Sunday=0 to Saturday=6 requires a complete segment row.");
    }
    const row = convention.segmentByWeekday[weekday];
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      throw new TypeError("Every weekday requires a complete segment row.");
    }
    const rowKeys = Object.keys(row).sort();
    if (rowKeys.length !== periodKinds.length || rowKeys.some((key, index) => key !== [...periodKinds].sort()[index])) {
      throw new TypeError("Each weekday row must contain exactly Rahu Kaal, Yamaganda and Gulika.");
    }
    for (const kind of periodKinds) {
      if (!Number.isInteger(row[kind]) || row[kind] < 1 || row[kind] > 8) {
        throw new RangeError("Each daylight period must select a segment from 1 through 8.");
      }
    }
  }
}

export function calculatePanchangDaylightSegmentsResearch(input: {
  sunriseUtc: string;
  sunsetUtc: string;
}) {
  const sunrise = parseUtcInstant(input?.sunriseUtc, "sunriseUtc");
  const sunset = parseUtcInstant(input?.sunsetUtc, "sunsetUtc");
  if (sunset <= sunrise) throw new RangeError("sunsetUtc must be later than sunriseUtc.");
  const segmentDurationMs = (sunset - sunrise) / 8;
  return {
    algorithm: PANCHANG_DAYLIGHT_SEGMENT_ALGORITHM,
    releaseStatus: PANCHANG_DAYLIGHT_SEGMENT_RELEASE_STATUS,
    sunriseUtc: new Date(sunrise).toISOString(),
    sunsetUtc: new Date(sunset).toISOString(),
    segmentDurationMs,
    segments: Array.from({ length: 8 }, (_, index) => {
      const start = sunrise + segmentDurationMs * index;
      const end = index === 7 ? sunset : sunrise + segmentDurationMs * (index + 1);
      return {
        segmentNumber: index + 1,
        startUtc: new Date(start).toISOString(),
        endUtc: new Date(end).toISOString(),
        durationMs: end - start,
        intervalSemantics: "[start,end)",
      };
    }),
    warnings: [
      "Research-only daylight segmentation; sunrise and sunset must be calculated for the selected location/date/profile.",
      "The engine divides the supplied daylight interval into eight equal elapsed-time segments; it does not use fixed clock hours.",
      "No sunrise boundary, high-latitude, polar-day or polar-night fallback is inferred.",
    ],
  };
}

export function resolvePanchangDayPeriodsResearch(input: PanchangDayPeriodResearchInput) {
  if (!input || !Number.isInteger(input.weekdayIndex) || input.weekdayIndex < 0 || input.weekdayIndex > 6) {
    throw new RangeError("weekdayIndex must be Sunday=0 through Saturday=6.");
  }
  validateConvention(input.convention);
  const daylight = calculatePanchangDaylightSegmentsResearch(input);
  const row = input.convention.segmentByWeekday[input.weekdayIndex];
  const periods = {} as Record<PanchangDayPeriodKind, {
    segmentNumber: number; startUtc: string; endUtc: string; durationMs: number;
  }>;
  for (const kind of ["rahu_kaal", "yamaganda", "gulika"] as const) {
    const segment = daylight.segments[row[kind] - 1];
    periods[kind] = {
      segmentNumber: segment.segmentNumber,
      startUtc: segment.startUtc,
      endUtc: segment.endUtc,
      durationMs: segment.durationMs,
    };
  }
  return {
    algorithm: "panchang-day-period-profile-table-research-v1",
    releaseStatus: PANCHANG_DAYLIGHT_SEGMENT_RELEASE_STATUS,
    conventionId: input.convention.conventionId.trim(),
    weekdayIndex: input.weekdayIndex,
    periods,
    sourceReferenceIds: input.convention.sourceReferenceIds.map((id) => id.trim()),
    warnings: [
      ...daylight.warnings,
      "Rahu Kaal, Yamaganda and Gulika segment indices are supplied by a versioned convention; this resolver does not assert a universal regional table.",
      ...(input.convention.sourceReferenceIds.length === 0 ? ["No source reference is attached to the supplied weekday table."] : []),
    ],
  };
}
