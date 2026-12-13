/**
 * Research-only D45 Akshavedamsa mapping.
 * Forty-five equal 2/3-degree portions; movable signs start Aries,
 * fixed signs Leo, dual signs Sagittarius. Approval pending.
 */
export const AKSHAVEDAMSA_ALGORITHM = "parashari-d45-movable-aries-fixed-leo-dual-sagittarius-45-equal-parts-v1";
export const AKSHAVEDAMSA_RELEASE_STATUS = "research_only" as const;
export const AKSHAVEDAMSA_SEGMENT_DEGREES = 30 / 45;

export interface AkshavedamsaResearchResult {
  algorithm: typeof AKSHAVEDAMSA_ALGORITHM;
  releaseStatus: typeof AKSHAVEDAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: number;
  akshavedamsaSign: number;
  akshavedamsaDegree: number;
  startingSign: number;
  modality: "movable" | "fixed" | "dual";
}

export function calculateAkshavedamsaResearch(rashiSign: number, rashiDegree: number): AkshavedamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  const modalityIndex = (rashiSign - 1) % 3;
  const modality = modalityIndex === 0 ? "movable" : modalityIndex === 1 ? "fixed" : "dual";
  const startingSign = modality === "movable" ? 1 : modality === "fixed" ? 5 : 9;
  const scaledPosition = rashiDegree / AKSHAVEDAMSA_SEGMENT_DEGREES;
  const nearestBoundary = Math.round(scaledPosition);
  const stablePosition = Math.abs(scaledPosition - nearestBoundary)
    <= Number.EPSILON * Math.max(1, Math.abs(scaledPosition)) * 4
    ? nearestBoundary
    : scaledPosition;
  const segmentIndex = Math.min(44, Math.floor(stablePosition));
  return {
    algorithm: AKSHAVEDAMSA_ALGORITHM,
    releaseStatus: AKSHAVEDAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: segmentIndex + 1,
    akshavedamsaSign: ((startingSign - 1 + segmentIndex) % 12) + 1,
    akshavedamsaDegree: (rashiDegree - segmentIndex * AKSHAVEDAMSA_SEGMENT_DEGREES) * 45,
    startingSign,
    modality,
  };
}
