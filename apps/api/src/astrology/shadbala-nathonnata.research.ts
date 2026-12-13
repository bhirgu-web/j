/**
 * Research-only Nathonnata Bala convention adapter.
 *
 * Day/night classification and the planet-specific score table are supplied
 * by a versioned convention. This module does not infer local solar day from
 * an arbitrary clock time or hardcode a traditional score table.
 */
import type { ShadbalaPlanet } from "./shadbala-aggregation.research";
import type { KalaBalaInputComponent } from "./kala-bala.research";

export const NATHONNATA_BALA_ALGORITHM = "kala-nathonnata-profile-table-research-v1";
export const NATHONNATA_BALA_RELEASE_STATUS = "research_only" as const;

export interface NathonnataBalaConvention {
  conventionId: string;
  sourceReferenceIds: string[];
  scores: Record<"day" | "night", Record<ShadbalaPlanet, number>>;
}

export interface NathonnataBalaResearchInput {
  planet: ShadbalaPlanet;
  solarPeriod: "day" | "night";
  convention: NathonnataBalaConvention;
}

const PLANETS: ShadbalaPlanet[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

export function calculateNathonnataBalaResearch(input: NathonnataBalaResearchInput) {
  if (!input || !PLANETS.includes(input.planet)) {
    throw new RangeError("A supported classical Shadbala planet is required.");
  }
  if (input.solarPeriod !== "day" && input.solarPeriod !== "night") {
    throw new TypeError("solarPeriod must be explicitly classified as day or night.");
  }
  const profile = input.convention;
  if (!profile || typeof profile.conventionId !== "string" ||
      !profile.conventionId.trim() || profile.conventionId.length > 160) {
    throw new TypeError("A bounded versioned Nathonnata conventionId is required.");
  }
  if (!Array.isArray(profile.sourceReferenceIds) ||
      profile.sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  if (!profile.scores || typeof profile.scores !== "object" ||
      !profile.scores.day || !profile.scores.night) {
    throw new TypeError("A complete day/night planet score table is required.");
  }
  for (const period of ["day", "night"] as const) {
    for (const planet of PLANETS) {
      const score = profile.scores[period][planet];
      if (!Number.isFinite(score) || score < 0) {
        throw new RangeError("Every day/night planet score must be finite and non-negative.");
      }
    }
  }

  const virupas = profile.scores[input.solarPeriod][input.planet];
  return {
    algorithm: NATHONNATA_BALA_ALGORITHM,
    releaseStatus: NATHONNATA_BALA_RELEASE_STATUS,
    component: "nathonnata" as const,
    planet: input.planet,
    solarPeriod: input.solarPeriod,
    conventionId: profile.conventionId.trim(),
    virupas: Number(virupas.toFixed(8)),
    rupas: Number((virupas / 60).toFixed(8)),
    sourceReferenceIds: [...profile.sourceReferenceIds],
    warnings: [
      "Research-only Nathonnata Bala adapter; day/night classification is supplied by the caller.",
      "The score table is convention-supplied and has not been certified against a classical edition or practitioner lineage.",
      "Solar-period determination must use the selected location, sunrise/sunset convention and polar-region policy.",
      ...(profile.sourceReferenceIds.length === 0 ? ["No source reference is attached to the supplied convention."] : []),
    ],
  };
}

export function toKalaBalaNathonnataComponent(
  result: ReturnType<typeof calculateNathonnataBalaResearch>,
): KalaBalaInputComponent {
  if (!result || result.releaseStatus !== "research_only" ||
      result.component !== "nathonnata" || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Nathonnata Bala result is required.");
  }
  return {
    component: "nathonnata",
    virupas: result.virupas,
    algorithmId: result.algorithm,
    conventionId: result.conventionId,
    sourceReferenceIds: [...new Set(result.sourceReferenceIds)],
  };
}
