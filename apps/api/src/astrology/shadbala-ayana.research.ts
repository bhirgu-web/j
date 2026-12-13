/**
 * Research-only Ayana Bala formula-profile adapter.
 *
 * Per-planet coefficients are supplied by a versioned, sourced convention.
 * No traditional coefficient, declination convention or clamping rule is
 * hardcoded. The caller supplies geocentric declination from its ephemeris.
 */
import type { ShadbalaPlanet } from "./shadbala-aggregation.research";
import type { KalaBalaInputComponent } from "./kala-bala.research";

export const AYANA_BALA_ALGORITHM = "kala-ayana-linear-profile-research-v1";
export const AYANA_BALA_RELEASE_STATUS = "research_only" as const;

export interface AyanaBalaPlanetFormula {
  offsetVirupas: number;
  virupasPerDeclinationDegree: number;
}

export interface AyanaBalaConvention {
  conventionId: string;
  sourceReferenceIds: string[];
  formulas: Record<ShadbalaPlanet, AyanaBalaPlanetFormula>;
}

export interface AyanaBalaResearchInput {
  planet: ShadbalaPlanet;
  declinationDegrees: number;
  convention: AyanaBalaConvention;
}

const PLANETS: ShadbalaPlanet[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

export function calculateAyanaBalaResearch(input: AyanaBalaResearchInput) {
  if (!input || !PLANETS.includes(input.planet)) {
    throw new RangeError("A supported classical Shadbala planet is required.");
  }
  if (!Number.isFinite(input.declinationDegrees) ||
      input.declinationDegrees < -90 || input.declinationDegrees > 90) {
    throw new RangeError("declinationDegrees must be finite and within [-90, 90].");
  }
  const profile = input.convention;
  if (!profile || typeof profile.conventionId !== "string" ||
      !profile.conventionId.trim() || profile.conventionId.length > 160) {
    throw new TypeError("A bounded versioned Ayana Bala conventionId is required.");
  }
  if (!Array.isArray(profile.sourceReferenceIds) ||
      profile.sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  if (!profile.formulas || typeof profile.formulas !== "object") {
    throw new TypeError("A complete per-planet Ayana formula table is required.");
  }
  for (const planet of PLANETS) {
    const formula = profile.formulas[planet];
    if (!formula || !Number.isFinite(formula.offsetVirupas) ||
        !Number.isFinite(formula.virupasPerDeclinationDegree)) {
      throw new TypeError("Every planet requires finite Ayana formula coefficients.");
    }
  }

  const formula = profile.formulas[input.planet];
  const rawVirupas = formula.offsetVirupas +
    formula.virupasPerDeclinationDegree * input.declinationDegrees;
  if (!Number.isFinite(rawVirupas) || rawVirupas < 0) {
    throw new RangeError("The selected Ayana convention produced a non-finite or negative Virupa value.");
  }
  const virupas = Number(rawVirupas.toFixed(8));
  return {
    algorithm: AYANA_BALA_ALGORITHM,
    releaseStatus: AYANA_BALA_RELEASE_STATUS,
    component: "ayana" as const,
    planet: input.planet,
    declinationDegrees: input.declinationDegrees,
    conventionId: profile.conventionId.trim(),
    appliedFormula: {
      offsetVirupas: formula.offsetVirupas,
      virupasPerDeclinationDegree: formula.virupasPerDeclinationDegree,
    },
    virupas,
    rupas: Number((virupas / 60).toFixed(8)),
    sourceReferenceIds: [...profile.sourceReferenceIds],
    warnings: [
      "Research-only Ayana Bala formula adapter; all coefficients are supplied by the selected convention.",
      "Declination must be geocentric and tied to the calculation instant, ephemeris provider and coordinate convention.",
      "No traditional north/south coefficient, range clamp or source-edition interpretation is assumed.",
      ...(profile.sourceReferenceIds.length === 0 ? ["No source reference is attached to the supplied convention."] : []),
    ],
  };
}

export function toKalaBalaAyanaComponent(
  result: ReturnType<typeof calculateAyanaBalaResearch>,
): KalaBalaInputComponent {
  if (!result || result.releaseStatus !== "research_only" ||
      result.component !== "ayana" || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Ayana Bala result is required.");
  }
  return {
    component: "ayana",
    virupas: result.virupas,
    algorithmId: result.algorithm,
    conventionId: result.conventionId,
    sourceReferenceIds: [...new Set(result.sourceReferenceIds)],
  };
}
