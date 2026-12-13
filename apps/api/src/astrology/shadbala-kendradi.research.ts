import type { SthanaBalaSubcomponentValue } from "./shadbala-sthana-aggregation.research";

/**
 * Research-only Kendradi Bala from a supplied whole-sign house number.
 * The caller is responsible for deriving the house under the selected
 * bhava convention; this module only applies the traditional Kendra /
 * Panaphara / Apoklima strength ladder.
 */
export const KENDRADI_BALA_ALGORITHM = "sthana-kendradi-house-group-60-30-15-research-v1";
export const KENDRADI_BALA_RELEASE_STATUS = "research_only" as const;

export interface KendradiBalaResearchInput {
  houseNumber: number;
  conventionId: string;
  sourceReferenceIds: string[];
}

const KENDRA = new Set([1, 4, 7, 10]);
const PANAPHARA = new Set([2, 5, 8, 11]);
const APOKLIMA = new Set([3, 6, 9, 12]);

export function calculateKendradiBalaResearch(input: KendradiBalaResearchInput) {
  if (!input || !Number.isInteger(input.houseNumber) || input.houseNumber < 1 || input.houseNumber > 12) {
    throw new RangeError("houseNumber must be an integer from 1 through 12.");
  }
  if (typeof input.conventionId !== "string" || !input.conventionId.trim() || input.conventionId.length > 160) {
    throw new TypeError("A bounded versioned conventionId is required.");
  }
  if (!Array.isArray(input.sourceReferenceIds) ||
      input.sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  const group = KENDRA.has(input.houseNumber)
    ? "kendra"
    : PANAPHARA.has(input.houseNumber) ? "panaphara"
    : APOKLIMA.has(input.houseNumber) ? "apoklima" : null;
  if (!group) throw new RangeError("House number is not in a supported Kendradi group.");
  const virupas = group === "kendra" ? 60 : group === "panaphara" ? 30 : 15;
  return {
    algorithm: KENDRADI_BALA_ALGORITHM,
    releaseStatus: KENDRADI_BALA_RELEASE_STATUS,
    component: "kendradi" as const,
    conventionId: input.conventionId.trim(),
    houseNumber: input.houseNumber,
    houseGroup: group,
    virupas,
    rupas: virupas / 60,
    sourceReferenceIds: [...input.sourceReferenceIds],
    warnings: [
      "Research-only Kendradi Bala subcomponent; house number is supplied by the caller.",
      "House number must be derived from the separately declared whole-sign or approved bhava convention.",
      "This is not complete Sthana Bala or total Shadbala.",
      ...(input.sourceReferenceIds.length === 0 ? ["No source reference is attached to the selected convention."] : []),
    ],
  };
}


export function toSthanaKendradiSubcomponentValue(
  result: ReturnType<typeof calculateKendradiBalaResearch>,
): SthanaBalaSubcomponentValue {
  if (!result || result.releaseStatus !== "research_only" ||
      result.component !== "kendradi" || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Kendradi Bala result is required.");
  }
  return {
    virupas: result.virupas,
    algorithmId: result.algorithm,
    sourceReferenceIds: [...new Set(result.sourceReferenceIds)],
    warnings: [...result.warnings, "Adapted from research-only Kendradi Bala; house derivation convention is not practitioner-certified."],
  };
}
