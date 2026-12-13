/**
 * Research-only Parashari D7 Saptamsa convention.
 * Each sign is divided into seven equal 30/7-degree portions. Odd signs
 * count from the sign itself; even signs count from the seventh sign.
 * Source edition and practitioner approval remain outstanding.
 */
export const SAPTAMSA_ALGORITHM = "parashari-d7-odd-self-even-seventh-seven-equal-parts-v1";
export const SAPTAMSA_RELEASE_STATUS = "research_only" as const;
export const SAPTAMSA_SEGMENT_DEGREES = 30 / 7;

export interface SaptamsaResearchResult {
  algorithm: typeof SAPTAMSA_ALGORITHM;
  releaseStatus: typeof SAPTAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  saptamsaSign: number;
  saptamsaDegree: number;
  startingSign: number;
  convention: "odd-self-even-seventh";
}

export function calculateSaptamsaResearch(
  rashiSign: number,
  rashiDegree: number,
): SaptamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const scaledPosition = rashiDegree / SAPTAMSA_SEGMENT_DEGREES;
  const nearestBoundary = Math.round(scaledPosition);
  const stablePosition = Math.abs(scaledPosition - nearestBoundary) <= Number.EPSILON * Math.max(1, Math.abs(scaledPosition)) * 4 ? nearestBoundary : scaledPosition;
  const segmentIndex = Math.min(6, Math.floor(stablePosition));
  const startingSign = rashiSign % 2 === 1 ? rashiSign : (rashiSign + 6 - 1) % 12 + 1;
  return {
    algorithm: SAPTAMSA_ALGORITHM,
    releaseStatus: SAPTAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: (segmentIndex + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7,
    saptamsaSign: ((startingSign - 1 + segmentIndex) % 12) + 1,
    saptamsaDegree: (stablePosition - segmentIndex) * 30,
    startingSign,
    convention: "odd-self-even-seventh",
  };
}
