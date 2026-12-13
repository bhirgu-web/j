/**
 * Research-only Samvatsara name resolver.
 *
 * The 60-year name sequence and the year index are supplied by a reviewed
 * tradition profile. This module deliberately does not infer the annual
 * boundary from Gregorian January 1 or invent an epoch/era conversion.
 */
export const PANCHANG_SAMVATSARA_ALGORITHM = "panchang-samvatsara-profile-resolver-research-v1";
export const PANCHANG_SAMVATSARA_RELEASE_STATUS = "research_only" as const;

export interface SamvatsaraName {
  index: number;
  nameEn: string;
  nameHi: string;
}
export interface SamvatsaraConvention {
  conventionId: string;
  sourceReferenceIds: readonly string[];
  names: readonly SamvatsaraName[];
  /** Explains how the caller obtained the 1..60 index; never assumed here. */
  yearIndexBasis: string;
}
export interface SamvatsaraResearchInput {
  /** 1-based year within the supplied 60-year cycle. */
  cycleYearIndex: number;
  convention: SamvatsaraConvention;
}

function requiredText(value: unknown, field: string, max = 200): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new TypeError(field + " must be a non-empty bounded string.");
  }
  return value.trim();
}

function validateConvention(convention: SamvatsaraConvention): void {
  if (!convention || typeof convention !== "object") throw new TypeError("A Samvatsara convention is required.");
  requiredText(convention.conventionId, "conventionId", 160);
  requiredText(convention.yearIndexBasis, "yearIndexBasis", 500);
  if (!Array.isArray(convention.sourceReferenceIds) ||
      convention.sourceReferenceIds.length === 0 ||
      convention.sourceReferenceIds.some((id) => typeof id !== "string" || !id.trim() || id.length > 160)) {
    throw new TypeError("A convention requires non-empty bounded source reference IDs.");
  }
  if (new Set(convention.sourceReferenceIds).size !== convention.sourceReferenceIds.length) {
    throw new TypeError("Samvatsara source reference IDs must be unique.");
  }
  if (!Array.isArray(convention.names) || convention.names.length !== 60) {
    throw new RangeError("A Samvatsara convention must provide exactly 60 names.");
  }
  const seen = new Set<number>();
  for (const item of convention.names) {
    if (!item || !Number.isInteger(item.index) || item.index < 1 || item.index > 60 || seen.has(item.index)) {
      throw new RangeError("Samvatsara names must have each unique index from 1 through 60.");
    }
    requiredText(item.nameEn, "Samvatsara English name");
    requiredText(item.nameHi, "Samvatsara Hindi name");
    seen.add(item.index);
  }
  if (seen.size !== 60) throw new RangeError("The Samvatsara sequence must cover all indices 1 through 60.");
}

/**
 * Resolves a name only after an upstream, explicitly selected calendar
 * convention has supplied the cycle index. Result remains research-only.
 */
export function resolveSamvatsaraResearch(input: SamvatsaraResearchInput) {
  if (!input || !Number.isInteger(input.cycleYearIndex) ||
      input.cycleYearIndex < 1 || input.cycleYearIndex > 60) {
    throw new RangeError("cycleYearIndex must be an integer from 1 through 60.");
  }
  validateConvention(input.convention);
  const selected = input.convention.names.find((item) => item.index === input.cycleYearIndex);
  if (!selected) throw new RangeError("No Samvatsara name exists for the supplied cycle index.");
  return {
    algorithm: PANCHANG_SAMVATSARA_ALGORITHM,
    releaseStatus: PANCHANG_SAMVATSARA_RELEASE_STATUS,
    conventionId: input.convention.conventionId.trim(),
    cycleYearIndex: selected.index,
    nameEn: selected.nameEn.trim(),
    nameHi: selected.nameHi.trim(),
    yearIndexBasis: input.convention.yearIndexBasis.trim(),
    sourceReferenceIds: [...input.convention.sourceReferenceIds],
    limitations: [
      "The caller must calculate the Samvatsara cycle index using the selected era and annual-boundary convention.",
      "No Gregorian-year shortcut, Chaitra boundary, regional era conversion or universal epoch is inferred.",
      "Research-only until the supplied sequence, era mapping and annual boundary are independently sourced and practitioner-reviewed.",
    ],
  };
}
