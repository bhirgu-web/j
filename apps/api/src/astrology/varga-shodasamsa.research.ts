/**
 * Research-only D16 Shodasamsa mapping profile.
 *
 * Convention encoded for engineering research: 16 equal 1°52′30″ portions;
 * movable signs begin from Aries, fixed signs from Leo, and dual signs from
 * Sagittarius, then proceed zodiacally. This is NOT source-edition or
 * practitioner approved and remains unavailable to customer-facing reports.
 */
export const SHODASAMSA_ALGORITHM = "parashari-d16-movable-aries-fixed-leo-dual-sagittarius-sixteen-equal-parts-v1";
export const SHODASAMSA_RELEASE_STATUS = "research_only" as const;
export const SHODASAMSA_SEGMENT_DEGREES = 30 / 16;

export interface ShodasamsaResearchResult {
  algorithm: typeof SHODASAMSA_ALGORITHM;
  releaseStatus: typeof SHODASAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: number;
  shodasamsaSign: number;
  shodasamsaDegree: number;
  startingSign: number;
  convention: "movable-aries_fixed-leo_dual-sagittarius";
}

function startingSignForD16(sign: number): number {
  const modality = (sign - 1) % 3;
  if (modality === 0) return 1;
  if (modality === 1) return 5;
  return 9;
}

export function calculateShodasamsaResearch(
  rashiSign: number,
  rashiDegree: number,
): ShodasamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const segmentIndex = Math.min(15, Math.floor((rashiDegree + 1e-10) / SHODASAMSA_SEGMENT_DEGREES));
  const startingSign = startingSignForD16(rashiSign);
  return {
    algorithm: SHODASAMSA_ALGORITHM,
    releaseStatus: SHODASAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: segmentIndex + 1,
    shodasamsaSign: ((startingSign - 1 + segmentIndex) % 12) + 1,
    shodasamsaDegree: (rashiDegree - segmentIndex * SHODASAMSA_SEGMENT_DEGREES) * 16,
    startingSign,
    convention: "movable-aries_fixed-leo_dual-sagittarius",
  };
}
