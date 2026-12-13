/**
 * Research-only Drik Bala aggregation from supplied Sphuta Drishti values.
 *
 * Aspect magnitude and benefic/malefic classification are inputs from a
 * separately versioned, source-reviewed aspect engine. This module applies
 * the selected quarter/full-weight rule only; it does not calculate aspects
 * or decide a planet's temporary/functional beneficence.
 */
import type { ShadbalaPlanet, ShadbalaComponentValue } from "./shadbala-aggregation.research";

export const DRIK_BALA_ALGORITHM = "shadbala-drik-quarter-weighted-sphuta-input-research-v1";
export const DRIK_BALA_RELEASE_STATUS = "research_only" as const;

export interface DrikBalaAspectInput {
  aspectingPlanet: ShadbalaPlanet;
  sphutaDrishtiVirupas: number;
  nature: "benefic" | "malefic" | "mercury_jupiter_full";
  sourceReferenceIds?: string[];
}

export interface DrikBalaResearchInput {
  targetPlanet: ShadbalaPlanet;
  receivedAspects: readonly DrikBalaAspectInput[];
  conventionId: string;
}

export function calculateDrikBalaResearch(input: DrikBalaResearchInput) {
  const planets: readonly ShadbalaPlanet[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];
  if (!input || !planets.includes(input.targetPlanet)) {
    throw new RangeError("A supported classical target planet is required.");
  }
  if (typeof input.conventionId !== "string" || !input.conventionId.trim() || input.conventionId.length > 160) {
    throw new TypeError("A bounded versioned conventionId is required.");
  }
  if (!Array.isArray(input.receivedAspects)) {
    throw new TypeError("receivedAspects must be an array.");
  }

  const contributions = input.receivedAspects.map((aspect, index) => {
    if (!aspect || !planets.includes(aspect.aspectingPlanet)) {
      throw new RangeError("Aspect " + index + " must be from one of the seven classical planets.");
    }
    if (aspect.aspectingPlanet === input.targetPlanet) {
      throw new RangeError("A planet cannot contribute a self-aspect to Drik Bala.");
    }
    if (!Number.isFinite(aspect.sphutaDrishtiVirupas) ||
        aspect.sphutaDrishtiVirupas < 0 || aspect.sphutaDrishtiVirupas > 60) {
      throw new RangeError("Sphuta Drishti must be between 0 and 60 Virupas.");
    }
    if (!["benefic", "malefic", "mercury_jupiter_full"].includes(aspect.nature)) {
      throw new RangeError("Unsupported Drik Bala aspect nature.");
    }
    if (aspect.nature === "mercury_jupiter_full" &&
        aspect.aspectingPlanet !== "mercury" && aspect.aspectingPlanet !== "jupiter") {
      throw new RangeError("Full-weight classification is reserved for Mercury or Jupiter.");
    }
    const sourceReferenceIds = aspect.sourceReferenceIds ?? [];
    if (!Array.isArray(sourceReferenceIds) ||
        sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
      throw new TypeError("Aspect source references must be non-empty bounded IDs.");
    }
    const normalizedSources = sourceReferenceIds.map((ref) => ref.trim());
    if (new Set(normalizedSources).size !== normalizedSources.length) {
      throw new TypeError("Aspect source references must not contain duplicates.");
    }
    const multiplier = aspect.nature === "mercury_jupiter_full"
      ? 1
      : aspect.nature === "benefic" ? 0.25 : -0.25;
    return {
      aspectingPlanet: aspect.aspectingPlanet,
      nature: aspect.nature,
      sphutaDrishtiVirupas: aspect.sphutaDrishtiVirupas,
      multiplier,
      contributionVirupas: aspect.sphutaDrishtiVirupas * multiplier,
      sourceReferenceIds: normalizedSources,
    };
  });
  const virupas = contributions.reduce((sum, item) => sum + item.contributionVirupas, 0);
  if (!Number.isFinite(virupas)) {
    throw new RangeError("Combined Drik Bala must remain finite.");
  }
  const warnings = [
    "Research-only Drik Bala; aspect magnitudes are supplied and not calculated by this module.",
    "Benefic/malefic classification is supplied and not inferred from natural or temporary relationships.",
    "Mercury/Jupiter full-weight treatment is applied only when explicitly selected by the caller.",
    "Drik Bala may be negative; source-edition and practitioner validation remain required.",
  ];
  return {
    algorithm: DRIK_BALA_ALGORITHM,
    releaseStatus: DRIK_BALA_RELEASE_STATUS,
    targetPlanet: input.targetPlanet,
    component: "drik" as const,
    conventionId: input.conventionId.trim(),
    contributions,
    virupas: Number(virupas.toFixed(8)),
    rupas: Number((virupas / 60).toFixed(8)),
    warnings,
  };
}


export function toShadbalaDrikComponentValue(
  result: ReturnType<typeof calculateDrikBalaResearch>,
): ShadbalaComponentValue {
  if (!result || result.releaseStatus !== "research_only" ||
      result.component !== "drik" || !Number.isFinite(result.virupas)) {
    throw new TypeError("A valid research-only Drik Bala result is required.");
  }
  const sourceReferenceIds = [...new Set(result.contributions.flatMap((item) => item.sourceReferenceIds))];
  return {
    virupas: result.virupas,
    algorithmId: result.algorithm,
    sourceReferenceIds,
    warnings: [
      ...result.warnings,
      "Adapted from research-only Drik Bala; source-edition and practitioner validation remain outstanding.",
      ...(sourceReferenceIds.length === 0 ? ["No source reference is attached to the Drik Bala result."] : []),
    ],
  };
}
