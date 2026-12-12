/**
 * Research-only D20 Vimsamsa mapping.
 *
 * Engineering convention: twenty equal 1°30′ portions. Movable signs start
 * from Aries, fixed signs from Sagittarius, and dual signs from Leo; portions
 * then advance zodiacally. This profile is not source-edition or practitioner
 * approved and must not be enabled in customer-facing reports.
 */
export const VIMSAMSA_ALGORITHM = "parashari-d20-movable-aries-fixed-sagittarius-dual-leo-twenty-equal-parts-v1";
export const VIMSAMSA_RELEASE_STATUS = "research_only" as const;
export const VIMSAMSA_SEGMENT_DEGREES = 30 / 20;

export interface VimsamsaResearchResult {
  algorithm: typeof VIMSAMSA_ALGORITHM;
  releaseStatus: typeof VIMSAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: number;
  vimsamsaSign: number;
  vimsamsaDegree: number;
  startingSign: number;
  convention: "movable-aries_fixed-sagittarius_dual-leo";
}

function startingSignForD20(sign: number): number {
  const modality = (sign - 1) % 3;
  if (modality === 0) return 1;
  if (modality === 1) return 9;
  return 5;
}

export function calculateVimsamsaResearch(
  rashiSign: number,
  rashiDegree: number,
): VimsamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const segmentIndex = Math.min(19, Math.floor((rashiDegree + 1e-10) / VIMSAMSA_SEGMENT_DEGREES));
  const startingSign = startingSignForD20(rashiSign);
  return {
    algorithm: VIMSAMSA_ALGORITHM,
    releaseStatus: VIMSAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: segmentIndex + 1,
    vimsamsaSign: ((startingSign - 1 + segmentIndex) % 12) + 1,
    vimsamsaDegree: (rashiDegree - segmentIndex * VIMSAMSA_SEGMENT_DEGREES) * 20,
    startingSign,
    convention: "movable-aries_fixed-sagittarius_dual-leo",
  };
}
