/**
 * Research-only D24 Chaturvimsamsa mapping.
 * Odd signs begin from Leo; even signs begin from Cancer. Twenty-four equal
 * 1°15′ portions advance zodiacally. Source-edition and practitioner approval
 * are outstanding; this is not an enabled calculation profile.
 */
export const CHATURVIMSAMSA_ALGORITHM = "parashari-d24-odd-leo-even-cancer-twenty-four-equal-parts-v1";
export const CHATURVIMSAMSA_RELEASE_STATUS = "research_only" as const;
export const CHATURVIMSAMSA_SEGMENT_DEGREES = 30 / 24;

export interface ChaturvimsamsaResearchResult {
  algorithm: typeof CHATURVIMSAMSA_ALGORITHM;
  releaseStatus: typeof CHATURVIMSAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: number;
  chaturvimsamsaSign: number;
  chaturvimsamsaDegree: number;
  startingSign: number;
  convention: "odd-leo_even-cancer";
}

export function calculateChaturvimsamsaResearch(
  rashiSign: number,
  rashiDegree: number,
): ChaturvimsamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const segmentIndex = Math.min(23, Math.floor((rashiDegree + 1e-10) / CHATURVIMSAMSA_SEGMENT_DEGREES));
  const startingSign = rashiSign % 2 === 1 ? 5 : 4;
  return {
    algorithm: CHATURVIMSAMSA_ALGORITHM,
    releaseStatus: CHATURVIMSAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: segmentIndex + 1,
    chaturvimsamsaSign: ((startingSign - 1 + segmentIndex) % 12) + 1,
    chaturvimsamsaDegree: (rashiDegree - segmentIndex * CHATURVIMSAMSA_SEGMENT_DEGREES) * 24,
    startingSign,
    convention: "odd-leo_even-cancer",
  };
}
