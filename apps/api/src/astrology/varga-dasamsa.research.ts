/**
 * Research-only Parashari D10 convention.
 * Ten equal 3-degree portions: odd signs count from self, even signs
 * count from the ninth sign. Source edition and practitioner approval
 * are not yet recorded.
 */
export const DASAMSA_ALGORITHM = "parashari-d10-odd-self-even-ninth-ten-equal-parts-v1";
export const DASAMSA_RELEASE_STATUS = "research_only" as const;
export const DASAMSA_SEGMENT_DEGREES = 3;

export interface DasamsaResearchResult {
  algorithm: typeof DASAMSA_ALGORITHM;
  releaseStatus: typeof DASAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  dasamsaSign: number;
  dasamsaDegree: number;
  startingSign: number;
  convention: "odd-self-even-ninth";
}

export function calculateDasamsaResearch(rashiSign: number, rashiDegree: number): DasamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const segmentIndex = Math.min(9, Math.floor((rashiDegree + 1e-10) / DASAMSA_SEGMENT_DEGREES));
  const startingSign = rashiSign % 2 === 1 ? rashiSign : ((rashiSign - 1 + 8) % 12) + 1;
  return {
    algorithm: DASAMSA_ALGORITHM,
    releaseStatus: DASAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: (segmentIndex + 1) as DasamsaResearchResult["segment"],
    dasamsaSign: ((startingSign - 1 + segmentIndex) % 12) + 1,
    dasamsaDegree: (rashiDegree - segmentIndex * DASAMSA_SEGMENT_DEGREES) * 10,
    startingSign,
    convention: "odd-self-even-ninth",
  };
}
