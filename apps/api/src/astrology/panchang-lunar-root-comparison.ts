/**
 * Research-only comparison of published event times with independently computed
 * ephemeris roots. A passing comparison is not astronomical certification.
 * The caller must establish reference provenance and matching conventions.
 */
export interface RootComparisonInput {
  eventId: string;
  publishedUtc: string;
  independentUtc: string;
  publishedPrecision: "one_second" | "one_minute";
  reference: {
    ephemeris: string;
    version: string;
    timeScale: "UTC";
    convention: string;
  };
}

export function compareLunarMonthRoot(input: RootComparisonInput) {
  if (!input || !input.eventId?.trim() || !input.reference ||
      !input.reference.ephemeris?.trim() || !input.reference.version?.trim() ||
      !input.reference.convention?.trim() || input.reference.timeScale !== "UTC") {
    throw new TypeError("Explicit event identity and pinned UTC reference provenance are required.");
  }
  if (input.publishedPrecision !== "one_second" && input.publishedPrecision !== "one_minute") {
    throw new TypeError("Unsupported published precision.");
  }
  const parse = (value: string): number => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) {
      throw new TypeError("Expected canonical UTC timestamp.");
    }
    const ms = Date.parse(value);
    if (!Number.isFinite(ms) || new Date(ms).toISOString() !==
        (value.includes(".") ? value : value.replace("Z", ".000Z"))) {
      throw new TypeError("Invalid UTC timestamp.");
    }
    return ms;
  };
  const deltaSeconds = (parse(input.independentUtc) - parse(input.publishedUtc)) / 1000;
  // Allow a full published unit because rounding vs truncation may be unknown.
  // This is a screening threshold, not an estimate of absolute accuracy.
  const screeningToleranceSeconds = input.publishedPrecision === "one_second" ? 1 : 60;
  return {
    eventId: input.eventId,
    deltaSeconds,
    screeningToleranceSeconds,
    withinPublishedUnit: Math.abs(deltaSeconds) <= screeningToleranceSeconds,
    releaseStatus: "research_only" as const,
  };
}
