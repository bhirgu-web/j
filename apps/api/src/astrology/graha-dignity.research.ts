/**
 * Research-only Parashari sign dignity lookup.
 * Returns only universally named exaltation, debilitation and domicile
 * relationships in this profile. It intentionally omits Moolatrikona,
 * friendship, temporary relations and node dignities.
 */
export const GRAHA_DIGNITY_ALGORITHM = "parashari-exaltation-debilitation-domicile-signs-v1";
export const GRAHA_DIGNITY_RELEASE_STATUS = "research_only" as const;
export type DignityPlanet = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn";
export type DignityStatus = "exalted" | "debilitated" | "own_sign" | "other_sign";

const TABLE: Record<DignityPlanet, { exalted: number; debilitated: number; own: readonly number[] }> = {
  sun: { exalted: 0, debilitated: 6, own: [4] },
  moon: { exalted: 1, debilitated: 7, own: [3] },
  mars: { exalted: 9, debilitated: 3, own: [0, 7] },
  mercury: { exalted: 5, debilitated: 11, own: [2, 5] },
  jupiter: { exalted: 3, debilitated: 9, own: [8, 11] },
  venus: { exalted: 11, debilitated: 5, own: [1, 6] },
  saturn: { exalted: 6, debilitated: 0, own: [9, 10] },
};

export function classifyGrahaDignity(planet: DignityPlanet, signIndex: number): {
  algorithm: typeof GRAHA_DIGNITY_ALGORITHM;
  releaseStatus: typeof GRAHA_DIGNITY_RELEASE_STATUS;
  planet: DignityPlanet;
  signIndex: number;
  status: DignityStatus;
  limitations: string[];
} {
  if (!Object.prototype.hasOwnProperty.call(TABLE, planet)) throw new RangeError("Unsupported classical planet for this dignity profile.");
  if (!Number.isInteger(signIndex) || signIndex < 0 || signIndex > 11) throw new RangeError("Sign index must be an integer from 0 to 11.");
  const profile = TABLE[planet];
  const status: DignityStatus = signIndex === profile.exalted
    ? "exalted"
    : signIndex === profile.debilitated
      ? "debilitated"
      : profile.own.includes(signIndex) ? "own_sign" : "other_sign";
  return {
    algorithm: GRAHA_DIGNITY_ALGORITHM,
    releaseStatus: GRAHA_DIGNITY_RELEASE_STATUS,
    planet,
    signIndex,
    status,
    limitations: [
      "Research-only sign dignity classification; degrees of deep exaltation, Moolatrikona and strength are not calculated.",
      "Friendship, temporary relations, combustion and retrograde dignity rules are not included.",
      "Rahu and Ketu dignity conventions vary and are intentionally not assigned.",
    ],
  };
}
