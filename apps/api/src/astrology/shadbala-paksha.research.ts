/**
 * Research-only Paksha Bala convention adapter.
 *
 * The waxing/waning Paksha is supplied by the astronomical Panchang layer;
 * the planet-specific score table is versioned and supplied by a convention.
 * This module does not invent benefic/malefic weights or derive tithi.
 */
import type { ShadbalaPlanet } from "./shadbala-aggregation.research";
import type { KalaBalaInputComponent } from "./kala-bala.research";

export const PAKSHA_BALA_ALGORITHM = "kala-paksha-profile-table-research-v1";
export const PAKSHA_BALA_RELEASE_STATUS = "research_only" as const;
export type PakshaPhase = "shukla" | "krishna";

export interface PakshaBalaConvention {
  conventionId: string;
  sourceReferenceIds: string[];
  scores: Record<PakshaPhase, Record<ShadbalaPlanet, number>>;
}

export interface PakshaBalaResearchInput {
  planet: ShadbalaPlanet;
  paksha: PakshaPhase;
  convention: PakshaBalaConvention;
}

const PLANETS: ShadbalaPlanet[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

export function calculatePakshaBalaResearch(input: PakshaBalaResearchInput) {
  if (!input || !PLANETS.includes(input.planet)) {
    throw new RangeError("A supported classical Shadbala planet is required.");
  }
  if (input.paksha !== "shukla" && input.paksha !== "krishna") {
    throw new TypeError("paksha must be shukla or krishna.");
  }
  const profile = input.convention;
  if (!profile || typeof profile.conventionId !== "string" ||
      !profile.conventionId.trim() || profile.conventionId.length > 160) {
    throw new TypeError("A bounded versioned Paksha Bala conventionId is required.");
  }
  if (!Array.isArray(profile.sourceReferenceIds) ||
      profile.sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  if (!profile.scores || typeof profile.scores !== "object" ||
      !profile.scores.shukla || !profile.scores.krishna) {
    throw new TypeError("A complete Shukla/Krishna planet score table is required.");
  }
  for (const phase of ["shukla", "krishna"] as const) {
    for (const planet of PLANETS) {
      const score = profile.scores[phase][planet];
      if (!Number.isFinite(score) || score < 0) {
        throw new RangeError("Every Paksha score must be finite and non-negative.");
      }
    }
  }

  const virupas = profile.scores[input.paksha][input.planet];
  return {
    algorithm: PAKSHA_BALA_ALGORITHM,
    releaseStatus: PAKSHA_BALA_RELEASE_STATUS,
    component: "paksha" as const,
    planet: input.planet,
    paksha: input.paksha,
    conventionId: profile.conventionId.trim(),
    virupas: Number(virupas.toFixed(8)),
    rupas: Number((virupas / 60).toFixed(8)),
    sourceReferenceIds: [...profile.sourceReferenceIds],
    warnings: [
      "Research-only Paksha Bala adapter; Shukla/Krishna phase is supplied by the astronomical layer.",
      "The score table is convention-supplied; waxing/waning weighting and source-edition rules require practitioner review.",
      "This adapter does not derive Paksha Bala from angular elongation or claim a complete Shadbala result.",
      ...(profile.sourceReferenceIds.length === 0 ? ["No source reference is attached to the supplied convention."] : []),
    ],
  };
}

export function toKalaBalaPakshaComponent(
  result: ReturnType<typeof calculatePakshaBalaResearch>,
): KalaBalaInputComponent {
  if (!result || result.releaseStatus !== "research_only" ||
      result.component !== "paksha" || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Paksha Bala result is required.");
  }
  return {
    component: "paksha",
    virupas: result.virupas,
    algorithmId: result.algorithm,
    conventionId: result.conventionId,
    sourceReferenceIds: [...new Set(result.sourceReferenceIds)],
  };
}
