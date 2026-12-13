/**
 * Research-only Parashari Ashtakavarga.
 * Seven planetary BAV tables use the eight contributors (seven classical
 * planets plus Lagna). SAV is the sign-wise sum of the seven planetary BAVs.
 * The fixed totals (48,49,39,54,56,52,39) and 337 SAV total are runtime
 * integrity checks. Rahu/Ketu do not contribute in this profile.
 *
 * Table profile: BPHS Ashtakavarga benefic-house lists; chapter/verse
 * numbering varies by edition. Practitioner review and edition locator pending.
 */
export const ASHTAKAVARGA_ALGORITHM = "parashari-bphs-seven-bav-eight-contributors-sav-337-v1";
export const ASHTAKAVARGA_RELEASE_STATUS = "research_only" as const;
export const ASHTAKAVARGA_SOURCE_PROFILE = "bphs-ashtakavarga-benefic-house-tables-research";
export const ASHTAKAVARGA_CONTRIBUTORS = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "lagna"] as const;
export const ASHTAKAVARGA_PLANETS = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"] as const;
type Contributor = (typeof ASHTAKAVARGA_CONTRIBUTORS)[number];
type Planet = (typeof ASHTAKAVARGA_PLANETS)[number];

const EXPECTED_TOTALS: Record<Planet, number> = {
  sun: 48, moon: 49, mars: 39, mercury: 54, jupiter: 56, venus: 52, saturn: 39,
};

// House offsets are counted inclusively from each contributor's natal sign.
const BENEFIC_HOUSES: Record<Planet, Record<Contributor, readonly number[]>> = {
  sun: {
    sun:[1,2,4,7,8,9,10,11], moon:[3,6,10,11], mars:[1,2,4,7,8,9,10,11],
    mercury:[3,5,6,9,10,11,12], jupiter:[5,6,9,11], venus:[6,7,12],
    saturn:[1,2,4,7,8,9,10,11], lagna:[3,4,6,10,11,12],
  },
  moon: {
    sun:[3,6,7,8,10,11], moon:[1,3,6,7,10,11], mars:[2,3,5,6,9,10,11],
    mercury:[1,3,4,5,7,8,10,11], jupiter:[1,4,7,8,10,11,12],
    venus:[3,4,5,7,9,10,11], saturn:[3,5,6,11], lagna:[3,6,10,11],
  },
  mars: {
    sun:[3,5,6,10,11], moon:[3,6,11], mars:[1,2,4,7,8,10,11],
    mercury:[3,5,6,11], jupiter:[6,10,11,12], venus:[6,8,11,12],
    saturn:[1,4,7,8,9,10,11], lagna:[1,3,6,10,11],
  },
  mercury: {
    sun:[5,6,9,11,12], moon:[2,4,6,8,10,11], mars:[1,2,4,7,8,9,10,11],
    mercury:[1,3,5,6,9,10,11,12], jupiter:[6,8,11,12],
    venus:[1,2,3,4,5,8,9,11], saturn:[1,2,4,7,8,9,10,11],
    lagna:[1,2,4,6,8,10,11],
  },
  jupiter: {
    sun:[1,2,3,4,7,8,9,10,11], moon:[2,5,7,9,11],
    mars:[1,2,4,7,8,10,11], mercury:[1,2,4,5,6,9,10,11],
    jupiter:[1,2,3,4,7,8,10,11], venus:[2,5,6,9,10,11],
    saturn:[3,5,6,12], lagna:[1,2,4,5,6,7,9,10,11],
  },
  venus: {
    sun:[8,11,12], moon:[1,2,3,4,5,8,9,11,12], mars:[3,5,6,9,11,12],
    mercury:[3,5,6,9,11], jupiter:[5,8,9,10,11],
    venus:[1,2,3,4,5,8,9,10,11], saturn:[3,4,5,8,9,10,11],
    lagna:[1,2,3,4,5,8,9,11],
  },
  saturn: {
    sun:[1,2,4,7,8,10,11], moon:[3,6,11], mars:[3,5,6,10,11,12],
    mercury:[6,8,9,10,11,12], jupiter:[5,6,11,12], venus:[6,11,12],
    saturn:[3,5,6,11], lagna:[1,3,4,6,10,11],
  },
};

export interface AshtakavargaInput {
  signs: Record<Contributor, number>;
}

export interface AshtakavargaResult {
  algorithm: typeof ASHTAKAVARGA_ALGORITHM;
  releaseStatus: typeof ASHTAKAVARGA_RELEASE_STATUS;
  sourceProfile: typeof ASHTAKAVARGA_SOURCE_PROFILE;
  contributors: Record<Contributor, number>;
  bhinnashtakavarga: Record<Planet, number[]>;
  sarvashtakavarga: number[];
  bhinnashtakavargaByHouseFromLagna: Record<Planet, number[]>;
  planetTotals: Record<Planet, number>;
  sarvaTotal: number;
  houseScoresFromLagna: number[];
  limitations: string[];
}

export function calculateAshtakavargaResearch(input: AshtakavargaInput): AshtakavargaResult {
  if (!input || !input.signs) throw new TypeError("Eight contributor sign placements are required.");
  for (const contributor of ASHTAKAVARGA_CONTRIBUTORS) {
    const sign = input.signs[contributor];
    if (!Number.isInteger(sign) || sign < 0 || sign > 11) {
      throw new RangeError(contributor + " sign must be an integer from 0 to 11.");
    }
  }
  const bhinnashtakavarga = {} as Record<Planet, number[]>;
  const planetTotals = {} as Record<Planet, number>;
  for (const planet of ASHTAKAVARGA_PLANETS) {
    const scores = Array.from({ length: 12 }, () => 0);
    for (const contributor of ASHTAKAVARGA_CONTRIBUTORS) {
      for (const house of BENEFIC_HOUSES[planet][contributor]) {
        const targetSign = (input.signs[contributor] + house - 1) % 12;
        scores[targetSign] += 1;
      }
    }
    const total = scores.reduce((sum, score) => sum + score, 0);
    if (total !== EXPECTED_TOTALS[planet]) {
      throw new Error("Ashtakavarga table integrity failure for " + planet + ": expected " + EXPECTED_TOTALS[planet] + ", got " + total + ".");
    }
    bhinnashtakavarga[planet] = scores;
    planetTotals[planet] = total;
  }
  const sarvashtakavarga = Array.from({ length: 12 }, (_, sign) =>
    ASHTAKAVARGA_PLANETS.reduce((sum, planet) => sum + bhinnashtakavarga[planet][sign], 0));
  const sarvaTotal = sarvashtakavarga.reduce((sum, score) => sum + score, 0);
  if (sarvaTotal !== 337) throw new Error("Sarvashtakavarga total integrity failure: expected 337, got " + sarvaTotal + ".");
  const ascendantSign = input.signs.lagna;
  const bhinnashtakavargaByHouseFromLagna = Object.fromEntries(
    ASHTAKAVARGA_PLANETS.map((planet) => [planet, Array.from({ length: 12 }, (_, house) =>
      bhinnashtakavarga[planet][(ascendantSign + house) % 12])]),
  ) as Record<Planet, number[]>;
  const houseScoresFromLagna = Array.from({ length: 12 }, (_, house) =>
    sarvashtakavarga[(ascendantSign + house) % 12]);
  return {
    algorithm: ASHTAKAVARGA_ALGORITHM,
    releaseStatus: ASHTAKAVARGA_RELEASE_STATUS,
    sourceProfile: ASHTAKAVARGA_SOURCE_PROFILE,
    contributors: { ...input.signs },
    bhinnashtakavarga,
    sarvashtakavarga,
    bhinnashtakavargaByHouseFromLagna,
    planetTotals,
    sarvaTotal,
    houseScoresFromLagna,
    limitations: [
      "Research-only Parashari table profile; source edition, chapter/verse locator and practitioner approval are pending.",
      "Uses seven planetary BAV tables; eight contributors are the seven classical planets plus Lagna. Rahu/Ketu are excluded.",
      "Returns unmodified sign-wise BAV/SAV and Lagna-relative house views; Trikona Shodhana, Ekadhipatya Shodhana, Pinda and transit judgement are not implemented.",
      "SAV is the seven planetary BAV sum (337 bindus); no Lagna-only eighth table is produced in this profile.",
    ],
  };
}
