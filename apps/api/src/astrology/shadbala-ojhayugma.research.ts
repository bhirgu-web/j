/**
 * Research-only Ojhayugma Bala convention adapter.
 *
 * No gender/parity scoring table is embedded here. A reviewed, versioned
 * tradition profile must supply the planet classification and the six
 * parity/classification scores. This module validates and applies that
 * explicit profile; it does not invent a classical scoring convention.
 */
import type { ShadbalaPlanet } from "./shadbala-aggregation.research";
import type { SthanaBalaSubcomponentValue } from "./shadbala-sthana-aggregation.research";

export const OJHAYUGMA_BALA_ALGORITHM = "sthana-ojhayugma-profile-table-research-v1";
export const OJHAYUGMA_BALA_RELEASE_STATUS = "research_only" as const;

export type OjhayugmaPlanetClass = "masculine" | "feminine" | "neuter";
export type SignParity = "odd" | "even";

export interface OjhayugmaBalaConvention {
  conventionId: string;
  sourceReferenceIds: string[];
  planetClasses: Record<ShadbalaPlanet, OjhayugmaPlanetClass>;
  scores: Record<SignParity, Record<OjhayugmaPlanetClass, number>>;
}

export interface OjhayugmaBalaResearchInput {
  planet: ShadbalaPlanet;
  signNumber: number;
  convention: OjhayugmaBalaConvention;
}

const PLANETS: ShadbalaPlanet[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];
const PLANET_CLASSES: OjhayugmaPlanetClass[] = ["masculine", "feminine", "neuter"];

export function calculateOjhayugmaBalaResearch(input: OjhayugmaBalaResearchInput) {
  if (!input || !PLANETS.includes(input.planet)) {
    throw new RangeError("A supported classical Shadbala planet is required.");
  }
  if (!Number.isInteger(input.signNumber) || input.signNumber < 1 || input.signNumber > 12) {
    throw new RangeError("signNumber must be an integer from 1 through 12.");
  }
  const profile = input.convention;
  if (!profile || typeof profile.conventionId !== "string" ||
      !profile.conventionId.trim() || profile.conventionId.length > 160) {
    throw new TypeError("A bounded versioned Ojhayugma conventionId is required.");
  }
  if (!Array.isArray(profile.sourceReferenceIds) ||
      profile.sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  if (!profile.planetClasses || !profile.scores) {
    throw new TypeError("The convention must define planet classes and both sign-parity score tables.");
  }

  for (const planet of PLANETS) {
    if (!PLANET_CLASSES.includes(profile.planetClasses[planet])) {
      throw new TypeError("The convention must classify every supported planet.");
    }
  }
  for (const parity of ["odd", "even"] as const) {
    for (const planetClass of PLANET_CLASSES) {
      const score = profile.scores[parity]?.[planetClass];
      if (!Number.isFinite(score) || score < 0) {
        throw new RangeError("Every convention score must be finite and non-negative.");
      }
    }
  }

  const parity: SignParity = input.signNumber % 2 === 1 ? "odd" : "even";
  const planetClass = profile.planetClasses[input.planet];
  const virupas = profile.scores[parity][planetClass];
  const warnings = [
    "Research-only Ojhayugma Bala adapter; planet classification and scoring are supplied by the selected convention.",
    "This module does not establish that the supplied convention matches a particular classical edition or lineage.",
    "This is not complete Sthana Bala or total Shadbala.",
    ...(profile.sourceReferenceIds.length === 0 ? ["No source reference is attached to the supplied convention."] : []),
  ];

  return {
    algorithm: OJHAYUGMA_BALA_ALGORITHM,
    releaseStatus: OJHAYUGMA_BALA_RELEASE_STATUS,
    planet: input.planet,
    component: "ojhayugma" as const,
    conventionId: profile.conventionId.trim(),
    signNumber: input.signNumber,
    signParity: parity,
    planetClass,
    virupas: Number(virupas.toFixed(8)),
    rupas: Number((virupas / 60).toFixed(8)),
    sourceReferenceIds: [...profile.sourceReferenceIds],
    warnings,
  };
}


export function toSthanaOjhayugmaSubcomponentValue(
  result: ReturnType<typeof calculateOjhayugmaBalaResearch>,
): SthanaBalaSubcomponentValue {
  if (!result || result.releaseStatus !== "research_only" ||
      result.component !== "ojhayugma" || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Ojhayugma Bala result is required.");
  }
  return {
    virupas: result.virupas,
    algorithmId: result.algorithm,
    sourceReferenceIds: [...new Set(result.sourceReferenceIds)],
    warnings: [...result.warnings, "Adapted from research-only Ojhayugma Bala; scoring convention is not practitioner-certified."],
  };
}
