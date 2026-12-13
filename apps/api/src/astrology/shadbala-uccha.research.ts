/**
 * Research-only Uccha Bala subcomponent of Sthana Bala.
 * Exaltation longitudes are supplied by a versioned source profile; no
 * graha-specific exaltation points are hard-coded by this calculator.
 */
import type { ShadbalaPlanet } from "./shadbala-aggregation.research";
import type { SthanaBalaSubcomponentValue } from "./shadbala-sthana-aggregation.research";

export const UCHCHA_BALA_ALGORITHM = "sthana-uchcha-antipodal-distance-research-v1";
export const UCHCHA_BALA_RELEASE_STATUS = "research_only" as const;

export interface UchchaBalaResearchInput {
  planet: ShadbalaPlanet;
  planetLongitudeDegrees: number;
  exaltationLongitudeDegrees: number;
  conventionId: string;
  sourceReferenceIds?: string[];
}

function validateLongitude(value: number, field: string): void {
  if (!Number.isFinite(value) || value < 0 || value >= 360) {
    throw new RangeError(field + " must be a finite longitude in [0, 360).");
  }
}

function shortestDistance(a: number, b: number): number {
  const delta = Math.abs(a - b);
  return Math.min(delta, 360 - delta);
}

export function calculateUchchaBalaResearch(input: UchchaBalaResearchInput) {
  if (!input || !["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"].includes(input.planet)) {
    throw new RangeError("A supported classical Shadbala planet is required.");
  }
  validateLongitude(input.planetLongitudeDegrees, "planetLongitudeDegrees");
  validateLongitude(input.exaltationLongitudeDegrees, "exaltationLongitudeDegrees");
  if (typeof input.conventionId !== "string" || !input.conventionId.trim()) {
    throw new TypeError("A versioned exaltation conventionId is required.");
  }
  const refs = input.sourceReferenceIds ?? [];
  if (!Array.isArray(refs) || refs.some((ref) => typeof ref !== "string" || !ref.trim())) {
    throw new TypeError("sourceReferenceIds must contain non-empty strings.");
  }
  const distance = shortestDistance(input.planetLongitudeDegrees, input.exaltationLongitudeDegrees);
  const virupas = Math.max(0, Math.min(60, (180 - distance) / 3));
  const warnings = [
    "Research-only Uccha Bala subcomponent; exaltation longitude is supplied by the caller and is not validated against a classical edition here.",
    "This is not the complete Sthana Bala or total Shadbala.",
    ...(refs.length === 0 ? ["No source reference is attached to the supplied exaltation convention."] : []),
  ];
  return {
    algorithm: UCHCHA_BALA_ALGORITHM,
    releaseStatus: UCHCHA_BALA_RELEASE_STATUS,
    planet: input.planet,
    subcomponent: "sthana_uccha" as const,
    conventionId: input.conventionId.trim(),
    distanceFromExaltationDegrees: Number(distance.toFixed(8)),
    virupas: Number(virupas.toFixed(8)),
    rupas: Number((virupas / 60).toFixed(8)),
    sourceReferenceIds: [...refs],
    warnings,
  };
}


export function toSthanaUcchaSubcomponentValue(
  result: ReturnType<typeof calculateUchchaBalaResearch>,
): SthanaBalaSubcomponentValue {
  if (!result || result.releaseStatus !== "research_only" ||
      result.subcomponent !== "sthana_uccha" || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Uccha Bala result is required.");
  }
  return {
    virupas: result.virupas,
    algorithmId: result.algorithm,
    sourceReferenceIds: [...new Set(result.sourceReferenceIds)],
    warnings: [...result.warnings, "Adapted from research-only Uccha Bala; exaltation convention is not practitioner-certified."],
  };
}
