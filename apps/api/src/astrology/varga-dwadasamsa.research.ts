/**
 * Research-only Parashari D12 convention.
 * Twelve equal 2-degree-30-minute portions count zodiacally from the
 * natal sign. Source edition and practitioner approval remain outstanding.
 */
export const DWADASAMSA_ALGORITHM = "parashari-d12-same-sign-twelve-equal-parts-v1";
export const DWADASAMSA_RELEASE_STATUS = "research_only" as const;
export const DWADASAMSA_SEGMENT_DEGREES = 2.5;

export interface DwadasamsaResearchResult {
  algorithm: typeof DWADASAMSA_ALGORITHM;
  releaseStatus: typeof DWADASAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
  dwadasamsaSign: number;
  dwadasamsaDegree: number;
  startingSign: number;
  convention: "same-sign-zodiacal";
}

export function calculateDwadasamsaResearch(rashiSign: number, rashiDegree: number): DwadasamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const segmentIndex = Math.min(11, Math.floor((rashiDegree + 1e-10) / DWADASAMSA_SEGMENT_DEGREES));
  return {
    algorithm: DWADASAMSA_ALGORITHM,
    releaseStatus: DWADASAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: (segmentIndex + 1) as DwadasamsaResearchResult["segment"],
    dwadasamsaSign: ((rashiSign - 1 + segmentIndex) % 12) + 1,
    dwadasamsaDegree: (rashiDegree - segmentIndex * DWADASAMSA_SEGMENT_DEGREES) * 12,
    startingSign: rashiSign,
    convention: "same-sign-zodiacal",
  };
}
