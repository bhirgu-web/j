/**
 * D1 Rashi identity mapping.
 * D1 is the natal sidereal sign/degree itself; no divisional redistribution occurs.
 * Research-only catalogue status is retained until upstream sidereal provenance is approved.
 */
export const VARGA_RASHI_ALGORITHM = "d1-rashi-identity-mapping-research-v1";
export const VARGA_RASHI_RELEASE_STATUS = "research_only" as const;

export function calculateRashiD1Research(longitudeDegrees: number) {
  if (!Number.isFinite(longitudeDegrees) || longitudeDegrees < 0 || longitudeDegrees >= 360) {
    throw new RangeError("longitudeDegrees must be a finite value in [0, 360).");
  }
  const signIndex = Math.floor(longitudeDegrees / 30);
  const degreeInSign = longitudeDegrees - signIndex * 30;
  return {
    algorithm: VARGA_RASHI_ALGORITHM,
    releaseStatus: VARGA_RASHI_RELEASE_STATUS,
    longitudeDegrees,
    signIndex,
    degreeInSign,
    limitations: [
      "Identity mapping only; accuracy depends entirely on the supplied sidereal longitude and its provenance.",
      "Research-only; this function does not calculate an ephemeris, ayanamsha, Lagna or house system.",
    ],
  };
}
