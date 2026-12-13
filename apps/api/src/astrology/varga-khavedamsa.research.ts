/**
 * Research-only D40 Khavedamsa mapping.
 * Forty equal 0.75-degree portions; odd signs count from Aries,
 * even signs count from Libra. Source edition/practitioner review pending.
 */
export const KHAVEDAMSA_ALGORITHM = "parashari-d40-odd-aries-even-libra-forty-equal-parts-v1";
export const KHAVEDAMSA_RELEASE_STATUS = "research_only" as const;
export const KHAVEDAMSA_SEGMENT_DEGREES = 30 / 40;

export interface KhavedamsaResearchResult {
  algorithm: typeof KHAVEDAMSA_ALGORITHM;
  releaseStatus: typeof KHAVEDAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: number;
  khavedamsaSign: number;
  khavedamsaDegree: number;
  startingSign: number;
}

export function calculateKhavedamsaResearch(rashiSign: number, rashiDegree: number): KhavedamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  const startingSign = rashiSign % 2 === 1 ? 1 : 7;
  const scaledPosition = rashiDegree / KHAVEDAMSA_SEGMENT_DEGREES;
  const nearestBoundary = Math.round(scaledPosition);
  const stablePosition = Math.abs(scaledPosition - nearestBoundary) <= Number.EPSILON * Math.max(1, Math.abs(scaledPosition)) * 4 ? nearestBoundary : scaledPosition;
  const segmentIndex = Math.min(39, Math.floor(stablePosition));
  return {
    algorithm: KHAVEDAMSA_ALGORITHM,
    releaseStatus: KHAVEDAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: segmentIndex + 1,
    khavedamsaSign: ((startingSign - 1 + segmentIndex) % 12) + 1,
    khavedamsaDegree: (stablePosition - segmentIndex) * 30,
    startingSign,
  };
}
