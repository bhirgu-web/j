/**
 * Research-only Choghadiya schedule resolver.
 *
 * Day/night sequences and labels are supplied by a versioned regional profile.
 * Both the night weekday and sequence are explicit; this avoids silently
 * assuming how a tradition assigns the post-sunset period.
 */
export const PANCHANG_CHOGHADIYA_ALGORITHM = "panchang-choghadiya-profile-sequence-research-v1";
export const PANCHANG_CHOGHADIYA_RELEASE_STATUS = "research_only" as const;

export type ChoghadiyaNature = "auspicious" | "inauspicious" | "mixed" | "neutral";

export interface ChoghadiyaEntry {
  name: string;
  nature: ChoghadiyaNature;
}

export interface ChoghadiyaConvention {
  conventionId: string;
  sourceReferenceIds: string[];
  daySequenceByWeekday: Record<number, ChoghadiyaEntry[]>;
  nightSequenceByWeekday: Record<number, ChoghadiyaEntry[]>;
}

export interface ChoghadiyaResearchInput {
  sunriseUtc: string;
  sunsetUtc: string;
  nextSunriseUtc: string;
  dayWeekdayIndex: number;
  nightWeekdayIndex: number;
  convention: ChoghadiyaConvention;
}

function instant(value: string, field: string): number {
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
  const result = Date.parse(value);
  if (!Number.isFinite(result)) throw new RangeError(`${field} must be a valid instant.`);
  return result;
}

function makeSegments(start: number, end: number, sequence: ChoghadiyaEntry[]) {
  const duration = (end - start) / 8;
  return sequence.map((entry, index) => {
    const segmentStart = start + duration * index;
    const segmentEnd = index === 7 ? end : start + duration * (index + 1);
    return {
      sequenceNumber: index + 1,
      name: entry.name.trim(),
      nature: entry.nature,
      startUtc: new Date(segmentStart).toISOString(),
      endUtc: new Date(segmentEnd).toISOString(),
      durationMs: segmentEnd - segmentStart,
      intervalSemantics: "[start,end)" as const,
    };
  });
}

function validateSequence(sequence: ChoghadiyaEntry[] | undefined, field: string): void {
  if (!Array.isArray(sequence) || sequence.length !== 8) {
    throw new TypeError(`${field} must contain exactly eight Choghadiya entries.`);
  }
  for (const entry of sequence) {
    if (!entry || typeof entry.name !== "string" || !entry.name.trim() || entry.name.length > 80 ||
        !["auspicious", "inauspicious", "mixed", "neutral"].includes(entry.nature)) {
      throw new TypeError(`${field} entries require a bounded name and supported nature.`);
    }
  }
}

function validateWeekdaySequences(
  table: Record<number, ChoghadiyaEntry[]> | undefined,
  field: string,
): void {
  if (!table || typeof table !== "object" || Array.isArray(table)) {
    throw new TypeError(`${field} must define all seven weekday sequences.`);
  }
  const keys = Object.keys(table).sort();
  if (keys.length !== 7 || keys.some((key, index) => key !== String(index))) {
    throw new TypeError(`${field} must contain exactly weekday keys 0 through 6.`);
  }
  for (let weekday = 0; weekday <= 6; weekday++) {
    if (!Object.prototype.hasOwnProperty.call(table, weekday)) {
      throw new TypeError(`${field} must define every weekday from Sunday=0 through Saturday=6.`);
    }
    validateSequence(table[weekday], `${field}[${weekday}]`);
  }
}

export function resolveChoghadiyaResearch(input: ChoghadiyaResearchInput) {
  const sunrise = instant(input?.sunriseUtc, "sunriseUtc");
  const sunset = instant(input?.sunsetUtc, "sunsetUtc");
  const nextSunrise = instant(input?.nextSunriseUtc, "nextSunriseUtc");
  if (!(sunrise < sunset && sunset < nextSunrise)) {
    throw new RangeError("Choghadiya instants must satisfy sunrise < sunset < nextSunrise.");
  }
  if (!Number.isInteger(input.dayWeekdayIndex) || input.dayWeekdayIndex < 0 || input.dayWeekdayIndex > 6 ||
      !Number.isInteger(input.nightWeekdayIndex) || input.nightWeekdayIndex < 0 || input.nightWeekdayIndex > 6) {
    throw new RangeError("Day and night weekday indices must be Sunday=0 through Saturday=6.");
  }
  const profile = input.convention;
  if (!profile || typeof profile.conventionId !== "string" ||
      !profile.conventionId.trim() || profile.conventionId.length > 160) {
    throw new TypeError("A bounded versioned Choghadiya conventionId is required.");
  }
  if (!Array.isArray(profile.sourceReferenceIds) ||
      profile.sourceReferenceIds.some((id) => typeof id !== "string" || !id.trim() || id.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  const normalizedSourceIds = profile.sourceReferenceIds.map((id) => id.trim());
  if (new Set(normalizedSourceIds).size !== normalizedSourceIds.length) {
    throw new TypeError("sourceReferenceIds must be unique after trimming.");
  }
  validateWeekdaySequences(profile.daySequenceByWeekday, "daySequenceByWeekday");
  validateWeekdaySequences(profile.nightSequenceByWeekday, "nightSequenceByWeekday");
  const daySequence = profile.daySequenceByWeekday[input.dayWeekdayIndex];
  const nightSequence = profile.nightSequenceByWeekday[input.nightWeekdayIndex];

  return {
    algorithm: PANCHANG_CHOGHADIYA_ALGORITHM,
    releaseStatus: PANCHANG_CHOGHADIYA_RELEASE_STATUS,
    conventionId: profile.conventionId.trim(),
    dayWeekdayIndex: input.dayWeekdayIndex,
    nightWeekdayIndex: input.nightWeekdayIndex,
    day: makeSegments(sunrise, sunset, daySequence),
    night: makeSegments(sunset, nextSunrise, nightSequence),
    sourceReferenceIds: normalizedSourceIds,
    warnings: [
      "Research-only Choghadiya schedule; the supplied day/night sequence must be validated against the selected regional tradition and source edition.",
      "Sunrise, sunset and next sunrise must come from the selected location and astronomical profile.",
      "The night weekday is explicit because traditions may differ in assigning post-sunset periods.",
      ...(profile.sourceReferenceIds.length === 0 ? ["No source reference is attached to the supplied sequence."] : []),
    ],
  };
}
