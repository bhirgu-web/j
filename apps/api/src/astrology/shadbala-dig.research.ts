/**
 * Research-only Dig Bala component calculator.
 *
 * The caller supplies the strongest and weakest directional longitudes from
 * its explicitly selected house/direction convention. They must be antipodal.
 * This keeps house-point selection separate from the strength calculation.
 * Source edition and practitioner approval are intentionally not implied.
 */
import type { ShadbalaPlanet, ShadbalaComponentValue } from "./shadbala-aggregation.research";

export const DIG_BALA_ALGORITHM = "dig-bala-antipodal-directional-points-research-v1";
export const DIG_BALA_RELEASE_STATUS = "research_only" as const;
const MAX_VIRUPAS = 60;
const ANTIPODAL_TOLERANCE_DEGREES = 1e-6;

export interface DigBalaResearchInput {
  planet: ShadbalaPlanet;
  planetLongitudeDegrees: number;
  strongestPointLongitudeDegrees: number;
  weakestPointLongitudeDegrees: number;
  sourceReferenceIds?: string[];
}

function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
}

function shortestAngularDistance(a: number, b: number): number {
  const delta = Math.abs(normalizeDegrees(a) - normalizeDegrees(b));
  return Math.min(delta, 360 - delta);
}

function validateLongitude(value: number, field: string): void {
  if (!Number.isFinite(value) || value < 0 || value >= 360) {
    throw new RangeError(field + " must be a finite longitude in [0, 360).");
  }
}

export function calculateDigBalaResearch(input: DigBalaResearchInput) {
  if (!input || !["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"].includes(input.planet)) {
    throw new RangeError("A supported classical Shadbala planet is required.");
  }
  validateLongitude(input.planetLongitudeDegrees, "planetLongitudeDegrees");
  validateLongitude(input.strongestPointLongitudeDegrees, "strongestPointLongitudeDegrees");
  validateLongitude(input.weakestPointLongitudeDegrees, "weakestPointLongitudeDegrees");

  const strongWeakSeparation = shortestAngularDistance(
    input.strongestPointLongitudeDegrees,
    input.weakestPointLongitudeDegrees,
  );
  if (Math.abs(strongWeakSeparation - 180) > ANTIPODAL_TOLERANCE_DEGREES) {
    throw new RangeError("Strongest and weakest Dig Bala points must be antipodal.");
  }
  const distanceFromStrongest = shortestAngularDistance(
    input.planetLongitudeDegrees,
    input.strongestPointLongitudeDegrees,
  );
  const virupas = Math.max(0, Math.min(MAX_VIRUPAS, MAX_VIRUPAS - distanceFromStrongest / 3));
  const sourceReferenceIds = input.sourceReferenceIds ?? [];
  if (!Array.isArray(sourceReferenceIds) || sourceReferenceIds.some((id) =>
    typeof id !== "string" || !id.trim() || id.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded strings.");
  }
  const normalizedSourceIds = sourceReferenceIds.map((id) => id.trim());
  if (new Set(normalizedSourceIds).size !== normalizedSourceIds.length) {
    throw new TypeError("sourceReferenceIds must not contain duplicates.");
  }

  const warnings = [
    "Research-only angular Dig Bala calculation; strongest/weakest directional points are supplied by the caller.",
    "The selected house-point convention, source edition and practitioner approval are not established by this calculator.",
    "No total Shadbala or strength-based prediction is inferred.",
  ];
  return {
    algorithm: DIG_BALA_ALGORITHM,
    releaseStatus: DIG_BALA_RELEASE_STATUS,
    planet: input.planet,
    component: "dig" as const,
    virupas: Number(virupas.toFixed(8)),
    rupas: Number((virupas / 60).toFixed(8)),
    distanceFromStrongestDegrees: Number(distanceFromStrongest.toFixed(8)),
    sourceReferenceIds: [...normalizedSourceIds],
    componentValue: {
      virupas: Number(virupas.toFixed(8)),
      algorithmId: DIG_BALA_ALGORITHM,
      sourceReferenceIds: [...normalizedSourceIds],
      warnings,
    },
    warnings,
  };
}


export function toShadbalaDigComponentValue(
  result: ReturnType<typeof calculateDigBalaResearch>,
): ShadbalaComponentValue {
  if (!result || result.releaseStatus !== "research_only" ||
      result.component !== "dig" || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Dig Bala result is required.");
  }
  const sourceReferenceIds = [...new Set(result.sourceReferenceIds)];
  return {
    virupas: result.virupas,
    algorithmId: result.algorithm,
    sourceReferenceIds,
    warnings: [
      ...result.warnings,
      "Adapted from research-only Dig Bala; source-edition and practitioner validation remain outstanding.",
      ...(sourceReferenceIds.length === 0 ? ["No source reference is attached to the Dig Bala result."] : []),
    ],
  };
}
