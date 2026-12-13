/**
 * Research-only Drekkana Bala convention adapter.
 *
 * The astronomical position determines the 10-degree Drekkana segment.
 * Classical scoring is supplied by an explicit versioned convention table;
 * this module deliberately embeds no traditional planet/segment scores.
 */
import type { ShadbalaPlanet } from "./shadbala-aggregation.research";
import type { SthanaBalaSubcomponentValue } from "./shadbala-sthana-aggregation.research";

export const DREKKANA_BALA_ALGORITHM = "sthana-drekkana-profile-table-research-v1";
export const DREKKANA_BALA_RELEASE_STATUS = "research_only" as const;

export interface DrekkanaBalaConvention {
  conventionId: string;
  sourceReferenceIds: string[];
  scores: Record<ShadbalaPlanet, [number, number, number]>;
}

export interface DrekkanaBalaResearchInput {
  planet: ShadbalaPlanet;
  longitudeWithinSignDegrees: number;
  convention: DrekkanaBalaConvention;
}

const PLANETS: ShadbalaPlanet[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

export function calculateDrekkanaBalaResearch(input: DrekkanaBalaResearchInput) {
  if (!input || !PLANETS.includes(input.planet)) {
    throw new RangeError("A supported classical Shadbala planet is required.");
  }
  const longitude = input.longitudeWithinSignDegrees;
  if (!Number.isFinite(longitude) || longitude < 0 || longitude >= 30) {
    throw new RangeError("longitudeWithinSignDegrees must be in the half-open interval [0, 30).");
  }

  const profile = input.convention;
  if (!profile || typeof profile.conventionId !== "string" ||
      !profile.conventionId.trim() || profile.conventionId.length > 160) {
    throw new TypeError("A bounded versioned Drekkana conventionId is required.");
  }
  if (!Array.isArray(profile.sourceReferenceIds) ||
      profile.sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  if (!profile.scores || typeof profile.scores !== "object" || Array.isArray(profile.scores)) {
    throw new TypeError("A complete planet-by-Drekkana score table is required.");
  }
  const scoreKeys = Object.keys(profile.scores).sort();
  const expectedKeys = [...PLANETS].sort();
  if (scoreKeys.length !== expectedKeys.length ||
      scoreKeys.some((key, index) => key !== expectedKeys[index])) {
    throw new TypeError("The Drekkana score table must contain exactly the seven supported classical planets.");
  }
  if (new Set(profile.sourceReferenceIds).size !== profile.sourceReferenceIds.length) {
    throw new TypeError("sourceReferenceIds must not contain duplicate IDs.");
  }

  for (const planet of PLANETS) {
    const scores = profile.scores[planet];
    if (!Array.isArray(scores) || scores.length !== 3 ||
        scores.some((score) => !Number.isFinite(score) || score < 0)) {
      throw new RangeError("Every planet requires exactly three finite non-negative scores; maxima belong to the versioned scoring convention.");
    }
  }

  const drekkanaNumber = Math.floor(longitude / 10) + 1;
  const virupas = profile.scores[input.planet][drekkanaNumber - 1];
  return {
    algorithm: DREKKANA_BALA_ALGORITHM,
    releaseStatus: DREKKANA_BALA_RELEASE_STATUS,
    planet: input.planet,
    component: "drekkana" as const,
    conventionId: profile.conventionId.trim(),
    longitudeWithinSignDegrees: longitude,
    drekkanaNumber,
    segmentStartDegrees: (drekkanaNumber - 1) * 10,
    segmentEndDegrees: drekkanaNumber * 10,
    virupas: Number(virupas.toFixed(8)),
    rupas: Number((virupas / 60).toFixed(8)),
    sourceReferenceIds: [...profile.sourceReferenceIds],
    warnings: [
      "Research-only Drekkana Bala adapter; the selected convention supplies every planet's three segment scores.",
      "The 10-degree segment boundary calculation does not establish that the supplied scoring table matches a classical edition or lineage.",
      "This is not complete Sthana Bala or total Shadbala.",
      ...(profile.sourceReferenceIds.length === 0 ? ["No source reference is attached to the supplied convention."] : []),
    ],
  };
}


/**
 * Preserve the convention-derived Drekkana result when feeding Sthana Bala
 * aggregation; no score is recomputed or silently normalized here.
 */
export function toSthanaDrekkanaSubcomponentValue(
  result: ReturnType<typeof calculateDrekkanaBalaResearch>,
): SthanaBalaSubcomponentValue {
  if (!result || result.releaseStatus !== "research_only" ||
      result.component !== "drekkana" || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Drekkana Bala result is required.");
  }
  return {
    virupas: result.virupas,
    algorithmId: result.algorithm,
    sourceReferenceIds: [...new Set(result.sourceReferenceIds)],
    warnings: [
      ...result.warnings,
      "Adapted from research-only Drekkana scoring supplied by convention; not practitioner-certified.",
    ],
  };
}
