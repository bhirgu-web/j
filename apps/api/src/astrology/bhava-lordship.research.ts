/**
 * Research-only Parashari whole-sign Bhava lordship map.
 * Uses the seven classical planetary rulers; no modern co-rulership or results.
 */
export const BHAVA_LORDSHIP_ALGORITHM = "parashari-classical-seven-lords-whole-sign-house-map-v1";
export const BHAVA_LORDSHIP_RELEASE_STATUS = "research_only" as const;
const SIGN_LORDS = ["mars","venus","mercury","moon","sun","mercury","venus","mars","jupiter","saturn","saturn","jupiter"] as const;
export interface BhavaPlacement {
  graha: string;
  longitudeDegrees: number;
}
export function calculateBhavaLordshipResearch(ascendantSignIndex: number, placements: readonly BhavaPlacement[]) {
  if (!Number.isInteger(ascendantSignIndex) || ascendantSignIndex < 0 || ascendantSignIndex > 11) {
    throw new RangeError("Ascendant sign index must be an integer from 0 through 11.");
  }
  if (!Array.isArray(placements)) throw new TypeError("Graha placements must be an array.");
  const byGraha = new Map<string, BhavaPlacement>();
  const occupantsByHouse = new Map<number, string[]>();
  for (const placement of placements) {
    if (!placement || typeof placement.graha !== "string" || !placement.graha.trim()) {
      throw new TypeError("Every placement requires a graha identifier.");
    }
    if (byGraha.has(placement.graha)) throw new RangeError("Duplicate graha placement: " + placement.graha);
    if (!Number.isFinite(placement.longitudeDegrees) || placement.longitudeDegrees < 0 || placement.longitudeDegrees >= 360) {
      throw new RangeError("Graha longitude must be normalized to [0, 360).");
    }
    byGraha.set(placement.graha, placement);
    const signIndex = Math.floor(placement.longitudeDegrees / 30);
    const house = ((signIndex - ascendantSignIndex + 12) % 12) + 1;
    const occupants = occupantsByHouse.get(house) ?? [];
    occupants.push(placement.graha);
    occupantsByHouse.set(house, occupants);
  }
  const houses = Array.from({length:12}, (_, index) => {
    const house = index + 1;
    const signIndex = (ascendantSignIndex + index) % 12;
    const lord = SIGN_LORDS[signIndex];
    const lordPlacement = byGraha.get(lord);
    const lordSignIndex = lordPlacement ? Math.floor(lordPlacement.longitudeDegrees / 30) : null;
    return {
      house,
      signIndex,
      lord,
      occupants: occupantsByHouse.get(house) ?? [],
      lordPlacedHouse: lordSignIndex === null ? null : ((lordSignIndex - ascendantSignIndex + 12) % 12) + 1,
    };
  });
  return {
    algorithm: BHAVA_LORDSHIP_ALGORITHM,
    releaseStatus: BHAVA_LORDSHIP_RELEASE_STATUS,
    houseSystem: "whole-sign" as const,
    ascendantSignIndex,
    houses,
    limitations: [
      "Classical seven-planet sign rulership only: Mars rules Scorpio, Saturn Aquarius, Jupiter Pisces.",
      "No Rahu/Ketu sign ownership, co-lordship, bhava chalit or alternate house systems are applied.",
      "House lord placement is structural data only; no house-result interpretation is inferred.",
      "Research-only pending tradition-specific practitioner review.",
    ],
  };
}
