/**
 * Research-only Tribhaga Bala convention adapter.
 *
 * The solar segment (first/middle/last third of day or night) is supplied
 * by a location-aware calendar layer. Scores come from a versioned profile;
 * no traditional planet/segment values are hardcoded here.
 */
import type { ShadbalaPlanet } from "./shadbala-aggregation.research";
import type { KalaBalaInputComponent } from "./kala-bala.research";

export const TRIBHAGA_BALA_ALGORITHM = "kala-tribhaga-profile-table-research-v1";
export const TRIBHAGA_BALA_RELEASE_STATUS = "research_only" as const;

export type TribhagaSolarSegment =
  | "day_first" | "day_middle" | "day_last"
  | "night_first" | "night_middle" | "night_last";

export interface TribhagaBalaConvention {
  conventionId: string;
  sourceReferenceIds: string[];
  scores: Record<TribhagaSolarSegment, Record<ShadbalaPlanet, number>>;
}

export interface TribhagaBalaResearchInput {
  planet: ShadbalaPlanet;
  solarSegment: TribhagaSolarSegment;
  convention: TribhagaBalaConvention;
}

const PLANETS: ShadbalaPlanet[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];
const SEGMENTS: TribhagaSolarSegment[] = [
  "day_first", "day_middle", "day_last",
  "night_first", "night_middle", "night_last",
];

export function calculateTribhagaBalaResearch(input: TribhagaBalaResearchInput) {
  if (!input || !PLANETS.includes(input.planet)) {
    throw new RangeError("A supported classical Shadbala planet is required.");
  }
  if (!SEGMENTS.includes(input.solarSegment)) {
    throw new TypeError("A supported day/night third must be supplied.");
  }
  const profile = input.convention;
  if (!profile || typeof profile.conventionId !== "string" ||
      !profile.conventionId.trim() || profile.conventionId.length > 160) {
    throw new TypeError("A bounded versioned Tribhaga conventionId is required.");
  }
  if (!Array.isArray(profile.sourceReferenceIds) ||
      profile.sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  const normalizedSources = profile.sourceReferenceIds.map((ref) => ref.trim());
  if (new Set(normalizedSources).size !== normalizedSources.length) {
    throw new TypeError("sourceReferenceIds must not contain duplicates.");
  }
  if (!profile.scores || typeof profile.scores !== "object" || Array.isArray(profile.scores)) {
    throw new TypeError("A complete six-segment planet score table is required.");
  }
  const segmentKeys = Object.keys(profile.scores).sort();
  const expectedSegments = [...SEGMENTS].sort();
  if (segmentKeys.length !== expectedSegments.length ||
      segmentKeys.some((key, index) => key !== expectedSegments[index])) {
    throw new TypeError("Exactly the six supported Tribhaga segment keys are required.");
  }
  for (const segment of SEGMENTS) {
    const row = profile.scores[segment];
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      throw new TypeError("Every day/night third requires a complete planet score row.");
    }
    const planetKeys = Object.keys(row).sort();
    const expectedPlanets = [...PLANETS].sort();
    if (planetKeys.length !== expectedPlanets.length ||
        planetKeys.some((key, index) => key !== expectedPlanets[index])) {
      throw new TypeError("Every Tribhaga row must contain exactly the seven classical planets.");
    }
    for (const planet of PLANETS) {
      if (!Number.isFinite(row[planet]) || row[planet] < 0) {
        throw new RangeError("Every Tribhaga score must be finite and non-negative.");
      }
    }
  }

  const virupas = profile.scores[input.solarSegment][input.planet];
  return {
    algorithm: TRIBHAGA_BALA_ALGORITHM,
    releaseStatus: TRIBHAGA_BALA_RELEASE_STATUS,
    component: "tribhaga" as const,
    planet: input.planet,
    solarSegment: input.solarSegment,
    conventionId: profile.conventionId.trim(),
    virupas: Number(virupas.toFixed(8)),
    rupas: Number((virupas / 60).toFixed(8)),
    sourceReferenceIds: normalizedSources,
    warnings: [
      "Research-only Tribhaga Bala adapter; the solar third is supplied by the caller.",
      "Solar day/night thirds must be derived from the selected location's sunrise and sunset instants, not fixed clock hours.",
      "The score table is convention-supplied and has not been certified against a classical edition or practitioner lineage.",
      ...(profile.sourceReferenceIds.length === 0 ? ["No source reference is attached to the supplied convention."] : []),
    ],
  };
}

export function toKalaBalaTribhagaComponent(
  result: ReturnType<typeof calculateTribhagaBalaResearch>,
): KalaBalaInputComponent {
  if (!result || result.releaseStatus !== "research_only" ||
      result.component !== "tribhaga" || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Tribhaga Bala result is required.");
  }
  return {
    component: "tribhaga",
    virupas: result.virupas,
    algorithmId: result.algorithm,
    conventionId: result.conventionId,
    sourceReferenceIds: [...new Set(result.sourceReferenceIds)],
  };
}
