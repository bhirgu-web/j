/**
 * Research-only Parashari D4 Chaturthamsa mapping.
 * Four equal 7°30' portions map from the natal sign to the 1st, 4th,
 * 7th and 10th signs respectively. This named convention is not approved.
 */
export const CHATURTHAMSA_ALGORITHM = "parashari-d4-same-fourth-seventh-tenth-equal-quarters-v1";
export const CHATURTHAMSA_RELEASE_STATUS = "research_only" as const;
export const CHATURTHAMSA_SEGMENT_DEGREES = 7.5;

export interface ChaturthamsaResearchResult {
  algorithm: typeof CHATURTHAMSA_ALGORITHM;
  releaseStatus: typeof CHATURTHAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: 1 | 2 | 3 | 4;
  chaturthamsaSign: number;
  chaturthamsaDegree: number;
  convention: "same-fourth-seventh-tenth";
}

export function calculateChaturthamsaResearch(
  rashiSign: number,
  rashiDegree: number,
): ChaturthamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const segmentIndex = Math.floor(rashiDegree / CHATURTHAMSA_SEGMENT_DEGREES);
  return {
    algorithm: CHATURTHAMSA_ALGORITHM,
    releaseStatus: CHATURTHAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: (segmentIndex + 1) as 1 | 2 | 3 | 4,
    chaturthamsaSign: ((rashiSign - 1 + segmentIndex * 3) % 12) + 1,
    chaturthamsaDegree: (rashiDegree - segmentIndex * CHATURTHAMSA_SEGMENT_DEGREES) * 4,
    convention: "same-fourth-seventh-tenth",
  };
}
