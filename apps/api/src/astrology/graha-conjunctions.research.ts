/**
 * Research-only same-sign Graha conjunction/co-presence inventory.
 * This reports geometry only: it does not infer an orb, strength, yoga or result.
 */
export const GRAHA_CONJUNCTION_ALGORITHM = "sidereal-same-rashi-graha-co-presence-v1";
export const GRAHA_CONJUNCTION_RELEASE_STATUS = "research_only" as const;
export interface GrahaConjunctionPlacement {
  graha: string;
  longitudeDegrees: number;
}
export interface GrahaConjunction {
  grahas: string[];
  signIndex: number;
  wholeSignHouse: number | null;
  pairwiseSeparationsDegrees: Array<{ firstGraha: string; secondGraha: string; separationDegrees: number }>;
}
function normalize(value: number): number {
  return ((value % 360) + 360) % 360;
}
function separation(a: number, b: number): number {
  const delta = Math.abs(normalize(a) - normalize(b));
  return Math.min(delta, 360 - delta);
}
export function calculateGrahaConjunctionsResearch(
  placements: readonly GrahaConjunctionPlacement[],
  ascendantSignIndex?: number,
) {
  if (!Array.isArray(placements)) throw new TypeError("Graha placements must be an array.");
  if (ascendantSignIndex !== undefined && (!Number.isInteger(ascendantSignIndex) || ascendantSignIndex < 0 || ascendantSignIndex > 11)) {
    throw new RangeError("Ascendant sign index must be an integer from 0 through 11.");
  }
  const seen = new Set<string>();
  const groups = new Map<number, GrahaConjunctionPlacement[]>();
  for (const placement of placements) {
    if (!placement || typeof placement.graha !== "string" || !placement.graha.trim()) {
      throw new TypeError("Every placement requires a graha identifier.");
    }
    if (seen.has(placement.graha)) throw new RangeError("Duplicate graha placement: " + placement.graha);
    seen.add(placement.graha);
    if (!Number.isFinite(placement.longitudeDegrees) || placement.longitudeDegrees < 0 || placement.longitudeDegrees >= 360) {
      throw new RangeError("Graha longitude must be normalized to [0, 360).");
    }
    const signIndex = Math.floor(placement.longitudeDegrees / 30);
    const group = groups.get(signIndex) ?? [];
    group.push(placement);
    groups.set(signIndex, group);
  }
  const conjunctions: GrahaConjunction[] = [];
  for (const [signIndex, members] of groups) {
    if (members.length < 2) continue;
    const pairwiseSeparationsDegrees = [];
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        pairwiseSeparationsDegrees.push({
          firstGraha: members[i].graha,
          secondGraha: members[j].graha,
          separationDegrees: separation(members[i].longitudeDegrees, members[j].longitudeDegrees),
        });
      }
    }
    conjunctions.push({
      grahas: members.map(member => member.graha),
      signIndex,
      wholeSignHouse: ascendantSignIndex === undefined ? null : ((signIndex - ascendantSignIndex + 12) % 12) + 1,
      pairwiseSeparationsDegrees,
    });
  }
  return {
    algorithm: GRAHA_CONJUNCTION_ALGORITHM,
    releaseStatus: GRAHA_CONJUNCTION_RELEASE_STATUS,
    conjunctions,
    limitations: [
      "Same-rashi co-presence only; no universal degree orb or conjunction-strength threshold is assumed.",
      "No combustion, planetary war, yoga formation, aspect blending or interpretive judgement is inferred.",
      "Rahu/Ketu inclusion is caller-controlled; the Kundli preview supplies both mean nodes.",
      "Research-only pending tradition-specific source and practitioner review.",
    ],
  };
}
