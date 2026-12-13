import type { ShadbalaComponentValue } from "./shadbala-aggregation.research";

/**
 * Research-only Cheshta Bala from a supplied Cheshta Kendra.
 *
 * This module evaluates the folded-kendra strength function only. The caller
 * must supply a kendra produced by a separately versioned, source-reviewed
 * ephemeris/convention adapter; this module does not derive mean/true
 * longitudes or the planet's Shighrocca.
 */
export const CHESHTA_KENDRA_BALA_ALGORITHM = "shadbala-cheshta-kendra-folded-angle-research-v1";
export const CHESHTA_KENDRA_BALA_RELEASE_STATUS = "research_only" as const;
const MAX_VIRUPAS = 60;
const SUPPORTED_PLANETS = ["mars", "mercury", "jupiter", "venus", "saturn"] as const;
type CheshtaPlanet = (typeof SUPPORTED_PLANETS)[number];

export interface CheshtaKendraBalaResearchInput {
  planet: CheshtaPlanet;
  cheshtaKendraDegrees: number;
  conventionId: string;
  sourceReferenceIds?: string[];
}

export function calculateCheshtaKendraBalaResearch(input: CheshtaKendraBalaResearchInput) {
  if (!input || !SUPPORTED_PLANETS.includes(input.planet)) {
    throw new RangeError("Cheshta Kendra Bala is supported here only for Mars, Mercury, Jupiter, Venus and Saturn.");
  }
  if (!Number.isFinite(input.cheshtaKendraDegrees) ||
      input.cheshtaKendraDegrees < 0 || input.cheshtaKendraDegrees > 360) {
    throw new RangeError("cheshtaKendraDegrees must be finite and within [0, 360].");
  }
  if (typeof input.conventionId !== "string" || !input.conventionId.trim() || input.conventionId.length > 160) {
    throw new TypeError("A bounded versioned conventionId is required.");
  }
  const refs = input.sourceReferenceIds ?? [];
  if (!Array.isArray(refs) || refs.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  const normalizedRefs = refs.map((ref) => ref.trim());
  if (new Set(normalizedRefs).size !== normalizedRefs.length) {
    throw new TypeError("sourceReferenceIds must not contain duplicates.");
  }

  const foldedKendraDegrees = Math.min(input.cheshtaKendraDegrees, 360 - input.cheshtaKendraDegrees);
  const virupas = Math.max(0, Math.min(MAX_VIRUPAS, foldedKendraDegrees / 3));
  const warnings = [
    "Research-only Cheshta Bala component; the Cheshta Kendra is supplied by the caller and is not derived here.",
    "The selected Shighrocca, mean/true longitude, time-scale and source-edition conventions require independent validation.",
    "Sun and Moon use separate traditional substitutions and are intentionally not accepted by this calculator.",
    "This component alone is not total Cheshta Bala or total Shadbala.",
    ...(refs.length === 0 ? ["No source reference is attached to the supplied convention."] : []),
  ];
  return {
    algorithm: CHESHTA_KENDRA_BALA_ALGORITHM,
    releaseStatus: CHESHTA_KENDRA_BALA_RELEASE_STATUS,
    planet: input.planet,
    component: "cheshta" as const,
    conventionId: input.conventionId.trim(),
    cheshtaKendraDegrees: input.cheshtaKendraDegrees,
    foldedKendraDegrees,
    virupas: Number(virupas.toFixed(8)),
    rupas: Number((virupas / 60).toFixed(8)),
    sourceReferenceIds: normalizedRefs,
    warnings,
  };
}


export function toShadbalaCheshtaComponentValue(
  result: ReturnType<typeof calculateCheshtaKendraBalaResearch>,
): ShadbalaComponentValue {
  if (!result || result.releaseStatus !== "research_only" ||
      result.component !== "cheshta" || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Cheshta Bala result is required.");
  }
  const sourceReferenceIds = [...new Set(result.sourceReferenceIds)];
  return {
    virupas: result.virupas,
    algorithmId: result.algorithm,
    sourceReferenceIds,
    warnings: [
      ...result.warnings,
      "Adapted from research-only Cheshta Bala; source-edition and practitioner validation remain outstanding.",
      ...(sourceReferenceIds.length === 0 ? ["No source reference is attached to the Cheshta Bala result."] : []),
    ],
  };
}
