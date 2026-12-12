/**
 * Research-only Parashari D3 Drekkana mapping.
 * Each sign is divided into three 10-degree portions:
 * first -> same sign; second -> fifth sign; third -> ninth sign.
 * This is one named convention only; no alternate Drekkana traditions are mixed.
 */
export const DREKKANA_ALGORITHM = "parashari-d3-same-fifth-ninth-equal-decans-v1";
export const DREKKANA_RELEASE_STATUS = "research_only" as const;
export const DREKKANA_SEGMENT_DEGREES = 10;

export interface DrekkanaResearchResult {
  algorithm: typeof DREKKANA_ALGORITHM;
  releaseStatus: typeof DREKKANA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: 1 | 2 | 3;
  drekkanaSign: number;
  drekkanaDegree: number;
  convention: "same-fifth-ninth";
}

export function calculateDrekkanaResearch(rashiSign: number, rashiDegree: number): DrekkanaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const segmentIndex = Math.floor(rashiDegree / DREKKANA_SEGMENT_DEGREES);
  const segment = (segmentIndex + 1) as 1 | 2 | 3;
  return {
    algorithm: DREKKANA_ALGORITHM,
    releaseStatus: DREKKANA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment,
    drekkanaSign: ((rashiSign - 1 + segmentIndex * 4) % 12) + 1,
    drekkanaDegree: (rashiDegree - segmentIndex * DREKKANA_SEGMENT_DEGREES) * 3,
    convention: "same-fifth-ninth",
  };
}
