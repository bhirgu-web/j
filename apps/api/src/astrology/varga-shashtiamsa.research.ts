/**
 * D60 Shashtiamsa research calculation.
 * BPHS Ch. 6.33 has two materially different modern readings:
 * (a) literal absolute Aries-based sign index; (b) count the same
 * number of signs from the occupied natal sign (used by some software).
 * Return both and require an explicit convention selection upstream.
 * D60 remains research-only and requires precise birth-time warning.
 */
export const SHASHTIAMSA_ALGORITHM = "bphs-d60-dual-convention-explicit-research-v1";
export const SHASHTIAMSA_RELEASE_STATUS = "research_only" as const;
export const SHASHTIAMSA_SEGMENT_DEGREES = 0.5;

export interface ShashtiamsaResearchResult {
  algorithm: typeof SHASHTIAMSA_ALGORITHM;
  releaseStatus: typeof SHASHTIAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: number;
  segmentDegree: number;
  bphsLiteralAriesSign: number;
  natalSignCountSign: number;
  evenSignNameOrdinal: number;
  oddSignNameOrdinal: number;
  conventionDisagreement: boolean;
  birthTimeSensitivityWarning: string;
}

export function calculateShashtiamsaResearch(rashiSign: number, rashiDegree: number): ShashtiamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  const segmentIndex = Math.min(59, Math.floor(rashiDegree / SHASHTIAMSA_SEGMENT_DEGREES));
  const segment = segmentIndex + 1;
  const bphsLiteralAriesSign = (segmentIndex % 12) + 1;
  const natalSignCountSign = ((rashiSign - 1 + segmentIndex) % 12) + 1;
  return {
    algorithm: SHASHTIAMSA_ALGORITHM,
    releaseStatus: SHASHTIAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment,
    segmentDegree: (rashiDegree - segmentIndex * SHASHTIAMSA_SEGMENT_DEGREES) * 60,
    bphsLiteralAriesSign,
    natalSignCountSign,
    evenSignNameOrdinal: rashiSign % 2 === 0 ? 60 - segmentIndex : segment,
    oddSignNameOrdinal: segment,
    conventionDisagreement: bphsLiteralAriesSign !== natalSignCountSign,
    birthTimeSensitivityWarning: "D60 is highly birth-time sensitive; verify birth-time accuracy and display both sign conventions until a practitioner approves the selected reading.",
  };
}
