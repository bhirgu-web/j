/**
 * Research-only Parashari graha drishti by whole-sign sign distance.
 * All seven classical planets aspect the 7th; Mars additionally 4th/8th,
 * Jupiter 5th/9th and Saturn 3rd/10th. Node aspects are intentionally omitted.
 */
export const GRAHA_DRISHTI_ALGORITHM = "parashari-classical-graha-drishti-whole-sign-v1";
export const GRAHA_DRISHTI_RELEASE_STATUS = "research_only" as const;
export type DrishtiPlanet = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn";
export interface DrishtiPlacement { planet: DrishtiPlanet; signIndex: number; }
export interface GrahaAspect {
  aspectingPlanet: DrishtiPlanet;
  targetPlanet: DrishtiPlanet;
  aspectHouseFromSource: number;
  targetSignIndex: number;
  targetHouseFromLagna: number;
}
const ASPECT_HOUSES: Record<DrishtiPlanet, readonly number[]> = {
  sun:[7], moon:[7], mars:[4,7,8], mercury:[7], jupiter:[5,7,9], venus:[7], saturn:[3,7,10],
};
export function calculateGrahaDrishtiResearch(
  placements: readonly DrishtiPlacement[],
  ascendantSignIndex: number,
): { algorithm: typeof GRAHA_DRISHTI_ALGORITHM; releaseStatus: typeof GRAHA_DRISHTI_RELEASE_STATUS; aspects: GrahaAspect[]; limitations: string[] } {
  if (!Array.isArray(placements)) throw new TypeError("Planet placements must be an array.");
  if (!Number.isInteger(ascendantSignIndex) || ascendantSignIndex < 0 || ascendantSignIndex > 11) throw new RangeError("Ascendant sign index must be 0 through 11.");
  const seen = new Set<string>();
  for (const placement of placements) {
    if (!placement || !Object.prototype.hasOwnProperty.call(ASPECT_HOUSES, placement.planet)) throw new RangeError("Unsupported planet in graha drishti input.");
    if (!Number.isInteger(placement.signIndex) || placement.signIndex < 0 || placement.signIndex > 11) throw new RangeError("Planet sign index must be 0 through 11.");
    if (seen.has(placement.planet)) throw new RangeError("Duplicate planet placement: " + placement.planet);
    seen.add(placement.planet);
  }
  const aspects: GrahaAspect[] = [];
  for (const source of placements) {
    const sourcePlanet = source.planet as DrishtiPlanet;
    for (const house of ASPECT_HOUSES[sourcePlanet]) {
      const targetSignIndex = (source.signIndex + house - 1) % 12;
      for (const target of placements) {
        if (target.planet === source.planet || target.signIndex !== targetSignIndex) continue;
        aspects.push({
          aspectingPlanet: sourcePlanet,
          targetPlanet: target.planet,
          aspectHouseFromSource: house,
          targetSignIndex,
          targetHouseFromLagna: ((targetSignIndex - ascendantSignIndex + 12) % 12) + 1,
        });
      }
    }
  }
  return {
    algorithm: GRAHA_DRISHTI_ALGORITHM,
    releaseStatus: GRAHA_DRISHTI_RELEASE_STATUS,
    aspects,
    limitations: [
      "Research-only sign-based Parashari aspects; no degree-based aspect strength or orb is calculated.",
      "Only seven classical planetary aspects are included; Rahu/Ketu aspect traditions are omitted.",
      "House targets use whole-sign houses only; alternative Bhava systems are not implemented.",
      "Aspect interpretation and benefic/malefic judgement are not included.",
    ],
  };
}
