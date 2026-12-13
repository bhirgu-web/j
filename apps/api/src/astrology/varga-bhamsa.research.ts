/**
 * Research-only D27 Bhamsa mapping using the elemental starting-sign profile:
 * fire -> Aries, earth -> Cancer, air -> Libra, water -> Capricorn.
 * Each Rashi is divided into 27 equal portions of 1° 6′ 40″.
 * This convention needs source-edition and practitioner approval.
 */
export const BHAMSA_ALGORITHM = "parashari-d27-element-fire-aries-earth-cancer-air-libra-water-capricorn-27-equal-parts-v1";
export const BHAMSA_RELEASE_STATUS = "research_only" as const;
export const BHAMSA_SEGMENT_DEGREES = 30 / 27;

export interface BhamsaResearchResult {
  algorithm: typeof BHAMSA_ALGORITHM;
  releaseStatus: typeof BHAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: number;
  bhamsaSign: number;
  bhamsaDegree: number;
  startingSign: number;
  element: "fire" | "earth" | "air" | "water";
}

const ELEMENT_STARTS = [
  { element: "fire", startingSign: 1 },
  { element: "earth", startingSign: 4 },
  { element: "air", startingSign: 7 },
  { element: "water", startingSign: 10 },
] as const;

export function calculateBhamsaResearch(
  rashiSign: number,
  rashiDegree: number,
): BhamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const elementIndex = (rashiSign - 1) % 4;
  const profile = ELEMENT_STARTS[elementIndex];
  const scaledPosition = rashiDegree / BHAMSA_SEGMENT_DEGREES;
  const nearestBoundary = Math.round(scaledPosition);
  const stablePosition = Math.abs(scaledPosition - nearestBoundary) <= Number.EPSILON * Math.max(1, Math.abs(scaledPosition)) * 4 ? nearestBoundary : scaledPosition;
  const segmentIndex = Math.min(26, Math.floor(stablePosition));
  return {
    algorithm: BHAMSA_ALGORITHM,
    releaseStatus: BHAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: segmentIndex + 1,
    bhamsaSign: ((profile.startingSign - 1 + segmentIndex) % 12) + 1,
    bhamsaDegree: (stablePosition - segmentIndex) * 30,
    startingSign: profile.startingSign,
    element: profile.element,
  };
}
