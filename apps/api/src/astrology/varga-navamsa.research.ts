/**
 * Research implementation of the Parashari Navamsa (D9) mapping.
 *
 * Convention: each Rashi is divided into nine equal 3°20′ amshas.
 * Movable signs start from themselves, fixed signs from the ninth sign
 * from themselves, and dual signs from the fifth sign from themselves.
 *
 * This is deliberately research-only. It is not wired into customer reports
 * and must not be enabled until source-edition and practitioner review metadata
 * are attached to the Varga profile.
 */
export const NAVAMSA_RESEARCH_ALGORITHM = "parashari-navamsa-nine-equal-segments-v1";
export const NAVAMSA_MAPPING_STATUS = "research_only" as const;
export const NAVAMSA_SEGMENT_DEGREES = 30 / 9;

export interface NavamsaResearchResult {
  algorithm: typeof NAVAMSA_RESEARCH_ALGORITHM;
  releaseStatus: typeof NAVAMSA_MAPPING_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segmentIndex: number;
  navamsaSign: number;
  navamsaDegree: number;
  convention: "movable-self_fixed-ninth_dual-fifth";
}

function assertSign(sign: number): void {
  if (!Number.isInteger(sign) || sign < 1 || sign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
}

function assertDegree(degree: number): void {
  if (!Number.isFinite(degree) || degree < 0 || degree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
}

function startingNavamsaSign(rashiSign: number): number {
  const modality = (rashiSign - 1) % 3;
  if (modality === 0) return rashiSign; // movable
  if (modality === 1) return ((rashiSign - 1 + 8) % 12) + 1; // fixed: ninth
  return ((rashiSign - 1 + 4) % 12) + 1; // dual: fifth
}

/** Maps one Rashi longitude to its Parashari Navamsa sign, for research use only. */
export function calculateNavamsaResearch(
  rashiSign: number,
  rashiDegree: number,
): NavamsaResearchResult {
  assertSign(rashiSign);
  assertDegree(rashiDegree);
  const segmentIndex = Math.floor(rashiDegree / NAVAMSA_SEGMENT_DEGREES);
  const start = startingNavamsaSign(rashiSign);
  const navamsaSign = ((start - 1 + segmentIndex) % 12) + 1;
  const navamsaDegree = (rashiDegree - segmentIndex * NAVAMSA_SEGMENT_DEGREES) * 9;
  return {
    algorithm: NAVAMSA_RESEARCH_ALGORITHM,
    releaseStatus: NAVAMSA_MAPPING_STATUS,
    rashiSign,
    rashiDegree,
    segmentIndex,
    navamsaSign,
    navamsaDegree,
    convention: "movable-self_fixed-ninth_dual-fifth",
  };
}
