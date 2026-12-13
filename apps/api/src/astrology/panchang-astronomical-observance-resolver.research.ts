import {
  validatePanchangObservanceEntry,
  type PanchangObservanceEntry,
  type PanchangObservanceProfileKind,
} from "./panchang-observance.registry";
import type {
  PanchangDayTransition,
  PanchangTransitionLimb,
} from "./panchang-day-transition-enumerator.research";

export const PANCHANG_ASTRONOMICAL_OBSERVANCE_RESOLVER_VERSION =
  "panchang-astronomical-observance-resolver-research-v1";

export interface PanchangObservanceMoments {
  sunrise?: string;
  sunset?: string;
  moonrise?: string;
  midnight?: string;
  pradosha?: string;
}

export interface PanchangLimbStartIndexes {
  /** Tithi paksha cycle index: 1..30 (1..15 Shukla, 16..30 Krishna). */
  tithi: number;
  /** Karana cycle index: 1..60. */
  karana: number;
  yoga: number;
  nakshatra: number;
}

export interface ResolveAstronomicalObservancesInput {
  localDate: string;
  profileKind: PanchangObservanceProfileKind;
  regionCode: string;
  monthSystem?: "amanta" | "purnimanta" | "solar" | "not_applicable";
  startUtc: string;
  endUtc: string;
  timeZone: string;
  startIndexes: PanchangLimbStartIndexes;
  moments: PanchangObservanceMoments;
  transitions: readonly PanchangDayTransition[];
  includeNonApproved?: boolean;
}

const LIMBS: readonly PanchangTransitionLimb[] = ["tithi", "karana", "yoga", "nakshatra"];

function parseUtc(value: string, field: string): number {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) {
    throw new TypeError(field + " must be a canonical ISO UTC timestamp.");
  }
  return date.getTime();
}

function validateStartIndexes(indexes: PanchangLimbStartIndexes): void {
  const limits: Record<PanchangTransitionLimb, number> = {
    tithi: 30, karana: 60, yoga: 27, nakshatra: 27,
  };
  for (const limb of LIMBS) {
    if (!Number.isInteger(indexes[limb]) || indexes[limb] < 1 || indexes[limb] > limits[limb]) {
      throw new RangeError("Invalid start index for " + limb + ".");
    }
  }
}

function advance(limb: PanchangTransitionLimb, index: number): number {
  const limit = limb === "tithi" ? 30 : limb === "karana" ? 60 : 27;
  return index === limit ? 1 : index + 1;
}

function matchesIndex(
  limb: PanchangTransitionLimb,
  currentIndex: number,
  expectedIndex: number,
  paksha?: "shukla" | "krishna",
): boolean {
  if (limb === "tithi") {
    const currentPaksha = currentIndex <= 15 ? "shukla" : "krishna";
    return currentIndex % 15 === (expectedIndex === 15 ? 0 : expectedIndex) &&
      (paksha === undefined || currentPaksha === paksha);
  }
  return currentIndex === expectedIndex;
}

/**
 * Resolves only astronomical limb rules against caller-supplied, already
 * resolved observance instants and starting limb indexes. It does not decide
 * pradosha/midnight conventions, month systems, solar ingress or festivals.
 */
export function resolveAstronomicalPanchangObservancesResearch(
  entries: readonly PanchangObservanceEntry[],
  input: ResolveAstronomicalObservancesInput,
) {
  if (!Array.isArray(entries)) throw new TypeError("Observance entries must be an array.");
  if (!input || typeof input !== "object") throw new TypeError("Resolver input is required.");
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(input.localDate) ||
      new Date(input.localDate + "T00:00:00.000Z").toISOString().slice(0, 10) !== input.localDate) {
    throw new TypeError("localDate must be a valid ISO calendar date.");
  }
  if (!Array.isArray(input.transitions)) throw new TypeError("transitions must be an array.");
  if (!input.moments || typeof input.moments !== "object") throw new TypeError("Resolved observance moments are required.");
  const startMs = parseUtc(input.startUtc, "startUtc");
  const endMs = parseUtc(input.endUtc, "endUtc");
  if (endMs <= startMs) throw new RangeError("endUtc must follow startUtc.");
  if (!input.timeZone || input.timeZone.length > 128) throw new TypeError("A bounded IANA timezone is required.");
  new Intl.DateTimeFormat("en", { timeZone: input.timeZone }).format(new Date(startMs));
  validateStartIndexes(input.startIndexes);
  if (!/^[A-Z]{2}(?:-[A-Z0-9]{1,8})?$/.test(input.regionCode)) throw new TypeError("Invalid regionCode.");

  const ordered = [...input.transitions].sort((a, b) =>
    Date.parse(a.utcInstant) - Date.parse(b.utcInstant));
  let previous = startMs;
  for (const transition of ordered) {
    const at = parseUtc(transition.utcInstant, "transition.utcInstant");
    if (!LIMBS.includes(transition.limb) || at <= startMs || at >= endMs || at < previous) {
      throw new RangeError("Transitions must be valid, ordered and inside the local civil day.");
    }
    previous = at;
  }

  const profileEntries = entries.map(validatePanchangObservanceEntry).filter((entry) =>
    entry.profileKind === input.profileKind &&
    entry.regionCodes.includes(input.regionCode) &&
    (input.includeNonApproved || entry.releaseStatus === "approved") &&
    entry.rule.kind === "panchang_limb");

  const resolved: Array<{
    observanceId: string;
    version: string;
    nameEn: string;
    nameHi: string;
    limb: PanchangTransitionLimb;
    observanceMoment: string;
    matchedAtUtc: string;
    releaseStatus: string;
    sourceReferenceIds: string[];
  }> = [];

  for (const entry of profileEntries) {
    if (entry.rule.kind !== "panchang_limb") continue;
    if (entry.rule.monthSystem && entry.rule.monthSystem !== "not_applicable" &&
        entry.rule.monthSystem !== input.monthSystem) continue;
    const limb = entry.rule.limb;
    const ruleMoment = entry.rule.observanceMoment;
    const moments = ruleMoment === "full_day"
      ? [input.startUtc]
      : [input.moments[ruleMoment as keyof PanchangObservanceMoments]].filter((x): x is string => Boolean(x));
    const matchAt = (momentMs: number) => {
      if (momentMs < startMs || momentMs >= endMs) return false;
      let index = input.startIndexes[limb];
      for (const transition of ordered) {
        if (transition.limb !== limb || Date.parse(transition.utcInstant) > momentMs) continue;
        index = advance(limb, index);
      }
      return matchesIndex(limb, index, entry.rule.index, entry.rule.paksha);
    };
    let matchedAtUtc: string | undefined;
    if (ruleMoment === "full_day") {
      let cursor = startMs;
      const segments = [
        ...ordered.filter((item) => item.limb === limb).map((item) => Date.parse(item.utcInstant)),
        endMs,
      ];
      for (const segmentEnd of segments) {
        if (matchAt(cursor)) { matchedAtUtc = new Date(cursor).toISOString(); break; }
        cursor = segmentEnd;
      }
    } else {
      for (const moment of moments) {
        const at = parseUtc(moment, "observance moment");
        if (matchAt(at)) { matchedAtUtc = moment; break; }
      }
    }
    if (matchedAtUtc) resolved.push({
      observanceId: entry.observanceId,
      version: entry.version,
      nameEn: entry.nameEn,
      nameHi: entry.nameHi,
      limb,
      observanceMoment: ruleMoment,
      matchedAtUtc,
      releaseStatus: entry.releaseStatus,
      sourceReferenceIds: [...entry.sourceReferenceIds],
    });
  }

  return {
    version: PANCHANG_ASTRONOMICAL_OBSERVANCE_RESOLVER_VERSION,
    releaseStatus: "research_only" as const,
    localDate: input.localDate,
    profileKind: input.profileKind,
    regionCode: input.regionCode,
    resolved,
    limitations: [
      "Starting limb indexes and observance instants are caller-supplied and require independently verified astronomical and regional conventions.",
      "Pradosha, midnight, full-day and month-system conventions are not inferred; the caller must supply the appropriate instant and month system.",
      "Solar ingress rules are not evaluated by this resolver.",
      "Research-only output; no customer-facing festival or vrat determination is authorized.",
    ],
  };
}
