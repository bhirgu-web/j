/**
 * Versioned Panchang observance catalogue contract.
 *
 * This module stores rule metadata only. It does not calculate festival dates,
 * infer regional practice, or populate an unverified observance calendar.
 */
export const PANCHANG_OBSERVANCE_RELEASE_STATUSES = [
  "research_only", "practitioner_review", "approved", "deprecated",
] as const;
export type PanchangObservanceReleaseStatus =
  (typeof PANCHANG_OBSERVANCE_RELEASE_STATUSES)[number];

export type PanchangObservanceProfileKind =
  | "local_location"
  | "rashtriya_central_station";

export type PanchangObservanceRule =
  | {
      kind: "panchang_limb";
      limb: "tithi" | "nakshatra" | "yoga" | "karana";
      index: number;
      paksha?: "shukla" | "krishna";
      observanceMoment: "sunrise" | "sunset" | "moonrise" | "midnight" | "pradosha" | "full_day";
      monthSystem?: "amanta" | "purnimanta" | "solar" | "not_applicable";
    }
  | {
      kind: "solar_ingress";
      signIndex: number;
      observanceMoment: "ingress_instant" | "local_sunrise";
    }
  | {
      kind: "fixed_gregorian";
      month: number;
      day: number;
    }
  | {
      kind: "manually_verified_date";
      localDate: string;
      verificationNote: string;
    };

export interface PanchangObservanceEntry {
  observanceId: string;
  version: string;
  nameEn: string;
  nameHi: string;
  profileKind: PanchangObservanceProfileKind;
  regionCodes: readonly string[];
  rule: PanchangObservanceRule;
  releaseStatus: PanchangObservanceReleaseStatus;
  sourceReferenceIds: readonly string[];
  reviewerId: string | null;
  reviewedAtUtc: string | null;
  approvedBy: string | null;
  approvedAtUtc: string | null;
  limitations: readonly string[];
}

const ID_PATTERN = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const UTC_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(field + " must be a non-empty string.");
  }
  return value.trim();
}

function validCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function validUtc(value: string): boolean {
  if (!UTC_PATTERN.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().replace(".000Z", "Z") === value.replace(/\.0+Z$/, "Z");
}

export function validatePanchangObservanceEntry(
  entry: PanchangObservanceEntry,
): PanchangObservanceEntry {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new TypeError("Observance entry is required.");
  const allowedEntryKeys = new Set(["observanceId", "version", "nameEn", "nameHi", "profileKind", "regionCodes", "rule", "releaseStatus", "sourceReferenceIds", "reviewerId", "reviewedAtUtc", "approvedBy", "approvedAtUtc", "limitations"]);
  if (Object.keys(entry).some((key) => !allowedEntryKeys.has(key))) {
    throw new TypeError("Observance entry contains unsupported fields.");
  }
  const id = requiredText(entry.observanceId, "observanceId");
  if (!ID_PATTERN.test(id)) throw new TypeError("observanceId has an invalid format.");
  if (!VERSION_PATTERN.test(entry.version)) throw new TypeError("version must use semantic x.y.z format.");
  requiredText(entry.nameEn, "nameEn");
  requiredText(entry.nameHi, "nameHi");
  if (!["local_location", "rashtriya_central_station"].includes(entry.profileKind)) {
    throw new RangeError("A supported Panchang profile kind is required.");
  }
  if (!Array.isArray(entry.regionCodes) || entry.regionCodes.length === 0 ||
      entry.regionCodes.some((code) => typeof code !== "string" || !/^[A-Z]{2}(?:-[A-Z0-9]{1,8})?$/.test(code))) {
    throw new TypeError("regionCodes must contain at least one valid uppercase region code.");
  }
  if (!PANCHANG_OBSERVANCE_RELEASE_STATUSES.includes(entry.releaseStatus)) {
    throw new RangeError("Unsupported observance release status.");
  }
  if (!Array.isArray(entry.sourceReferenceIds) ||
      entry.sourceReferenceIds.some((ref) =>
        typeof ref !== "string" || !ref.trim() || ref !== ref.trim() || ref.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain trimmed, non-empty identifiers up to 160 characters.");
  }
  if (new Set(entry.sourceReferenceIds).size !== entry.sourceReferenceIds.length) {
    throw new TypeError("sourceReferenceIds must be unique.");
  }
  if (!Array.isArray(entry.limitations) ||
      entry.limitations.some((item) => typeof item !== "string" || !item.trim())) {
    throw new TypeError("limitations must be an array.");
  }

  const rule = entry.rule;
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) throw new TypeError("A date rule is required.");
  const allowedRuleKeys: Record<string, readonly string[]> = {
    panchang_limb: ["kind", "limb", "index", "paksha", "observanceMoment", "monthSystem"],
    solar_ingress: ["kind", "signIndex", "observanceMoment"],
    fixed_gregorian: ["kind", "month", "day"],
    manually_verified_date: ["kind", "localDate", "verificationNote"],
  };
  const ruleKeys = allowedRuleKeys[rule.kind];
  if (!ruleKeys || Object.keys(rule).some((key) => !ruleKeys.includes(key))) {
    throw new TypeError("Date rule contains unsupported fields or kind.");
  }
  switch (rule.kind) {
    case "panchang_limb":
      if (!["tithi", "nakshatra", "yoga", "karana"].includes(rule.limb)) {
        throw new RangeError("Unsupported Panchang limb.");
      }
      if (!Number.isInteger(rule.index) || rule.index < 1 ||
          rule.index > (rule.limb === "tithi" ? 15 : rule.limb === "nakshatra" || rule.limb === "yoga" ? 27 : 60)) {
        throw new RangeError("Panchang limb index is outside its supported range.");
      }
      if (!["sunrise", "sunset", "moonrise", "midnight", "pradosha", "full_day"].includes(rule.observanceMoment)) {
        throw new RangeError("Unsupported observance moment.");
      }
      if (rule.limb === "tithi" && rule.paksha === undefined) {
        throw new TypeError("Tithi observance rules must specify Shukla or Krishna paksha.");
      }
      if (rule.limb !== "tithi" && rule.paksha !== undefined) {
        throw new TypeError("Paksha is valid only for a tithi observance rule.");
      }
      if (rule.paksha !== undefined && !["shukla", "krishna"].includes(rule.paksha)) {
        throw new RangeError("Unsupported paksha.");
      }
      if (rule.monthSystem !== undefined && !["amanta", "purnimanta", "solar", "not_applicable"].includes(rule.monthSystem)) {
        throw new RangeError("Unsupported lunar month system.");
      }
      break;
    case "solar_ingress":
      if (!Number.isInteger(rule.signIndex) || rule.signIndex < 0 || rule.signIndex > 11) {
        throw new RangeError("Solar signIndex must be between 0 and 11.");
      }
      if (!["ingress_instant", "local_sunrise"].includes(rule.observanceMoment)) {
        throw new RangeError("Unsupported solar-ingress observance moment.");
      }
      break;
    case "fixed_gregorian":
      if (!Number.isInteger(rule.month) || rule.month < 1 || rule.month > 12 ||
          !Number.isInteger(rule.day) || rule.day < 1 || rule.day > 31 ||
          !validCalendarDate("2000-" + String(rule.month).padStart(2, "0") + "-" + String(rule.day).padStart(2, "0"))) {
        throw new RangeError("Fixed Gregorian month/day is invalid.");
      }
      break;
    case "manually_verified_date":
      if (!validCalendarDate(rule.localDate)) {
        throw new TypeError("manually_verified_date requires an ISO local date.");
      }
      requiredText(rule.verificationNote, "verificationNote");
      break;
    default:
      throw new RangeError("Unsupported observance date rule.");
  }

  if (entry.releaseStatus === "approved") {
    if (entry.sourceReferenceIds.length === 0) {
      throw new TypeError("Approved observances require at least one source reference.");
    }
    requiredText(entry.reviewerId, "reviewerId");
    requiredText(entry.approvedBy, "approvedBy");
    if (entry.approvedBy === entry.reviewerId) throw new TypeError("Approver must be different from reviewer.");
    if (typeof entry.approvedAtUtc !== "string" || !validUtc(entry.approvedAtUtc)) throw new TypeError("Approved observances require a canonical UTC approval timestamp.");
    if (typeof entry.reviewedAtUtc !== "string" || !validUtc(entry.reviewedAtUtc)) {
      throw new TypeError("Approved observances require a canonical UTC review timestamp.");
    }
  } else if (entry.approvedBy != null || entry.approvedAtUtc != null) {
    throw new TypeError("Approval metadata is allowed only for approved observances.");
  } else if (entry.reviewedAtUtc !== null && entry.reviewedAtUtc !== undefined &&
             (typeof entry.reviewedAtUtc !== "string" || !validUtc(entry.reviewedAtUtc))) {
    throw new TypeError("reviewedAtUtc must be a canonical UTC timestamp.");
  }

  return {
    ...entry,
    observanceId: id,
    nameEn: entry.nameEn.trim(),
    nameHi: entry.nameHi.trim(),
    regionCodes: [...new Set(entry.regionCodes)],
    sourceReferenceIds: [...entry.sourceReferenceIds],
    limitations: entry.limitations.map((item) => item.trim()),
  };
}

/** In-memory versioned registry; persistence/publication is a separate concern. */
export function createPanchangObservanceRegistry(entries: readonly PanchangObservanceEntry[]) {
  if (!Array.isArray(entries)) throw new TypeError("Observance entries must be an array.");
  const index = new Map<string, PanchangObservanceEntry>();
  for (const raw of entries) {
    const entry = validatePanchangObservanceEntry(raw);
    const key = entry.observanceId + "@" + entry.version;
    if (index.has(key)) throw new TypeError("Duplicate observance registration: " + key);
    index.set(key, Object.freeze(entry));
  }
  return {
    list(profileKind?: PanchangObservanceProfileKind) {
      return [...index.values()].filter((entry) => profileKind === undefined || entry.profileKind === profileKind);
    },
    get(observanceId: string, version: string) {
      return index.get(observanceId + "@" + version);
    },
  };
}


export interface PanchangObservanceDateQuery {
  localDate: string;
  profileKind: PanchangObservanceProfileKind;
  regionCode: string;
  includeNonApproved?: boolean;
}

/**
 * Resolves only date-anchored catalogue entries (fixed Gregorian and
 * manually verified dates). Astronomical limb/solar-ingress rules are not
 * guessed from a date string and must be evaluated by their own engines.
 */
export function listDateAnchoredPanchangObservances(
  entries: readonly PanchangObservanceEntry[],
  query: PanchangObservanceDateQuery,
) {
  if (!Array.isArray(entries)) throw new TypeError("Observance entries must be an array.");
  if (!query || !validCalendarDate(query.localDate)) {
    throw new TypeError("A valid ISO localDate is required.");
  }
  if (!["local_location", "rashtriya_central_station"].includes(query.profileKind)) {
    throw new RangeError("A supported Panchang profile kind is required.");
  }
  if (typeof query.regionCode !== "string" || !/^[A-Z]{2}(?:-[A-Z0-9]{1,8})?$/.test(query.regionCode)) {
    throw new TypeError("A valid uppercase regionCode is required.");
  }
  const [year, month, day] = query.localDate.split("-").map(Number);
  return entries
    .map(validatePanchangObservanceEntry)
    .filter((entry) => {
      if (entry.profileKind !== query.profileKind || !entry.regionCodes.includes(query.regionCode)) return false;
      if (!query.includeNonApproved && entry.releaseStatus !== "approved") return false;
      if (entry.rule.kind === "manually_verified_date") return entry.rule.localDate === query.localDate;
      if (entry.rule.kind === "fixed_gregorian") return entry.rule.month === month && entry.rule.day === day;
      return false;
    })
    .map((entry) => ({
      observanceId: entry.observanceId,
      version: entry.version,
      nameEn: entry.nameEn,
      nameHi: entry.nameHi,
      profileKind: entry.profileKind,
      regionCodes: [...entry.regionCodes],
      releaseStatus: entry.releaseStatus,
      sourceReferenceIds: [...entry.sourceReferenceIds],
      ruleKind: entry.rule.kind,
      limitations: [...entry.limitations],
    }));
}
