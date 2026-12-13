/**
 * Research-only adapters for Kala Bala time-ruler subcomponents:
 * Varsha, Masa, Vara and Hora.
 *
 * This layer only maps a caller-resolved ruler identifier to a versioned
 * score. It does not derive the ruler or assume regional calendar rules.
 */
import type { KalaBalaInputComponent, KalaBalaComponent } from "./kala-bala.research";

export const KALA_PERIOD_RULER_ALGORITHM = "kala-period-ruler-profile-table-research-v1";
export const KALA_PERIOD_RULER_RELEASE_STATUS = "research_only" as const;
export type KalaPeriodRulerComponent = Extract<KalaBalaComponent, "varsha" | "masa" | "vara" | "hora">;

export interface KalaPeriodRulerConvention {
  conventionId: string;
  sourceReferenceIds: string[];
  scoresByRulerId: Record<string, number>;
}

export interface KalaPeriodRulerResearchInput {
  component: KalaPeriodRulerComponent;
  rulerId: string;
  convention: KalaPeriodRulerConvention;
}

export function calculateKalaPeriodRulerBalaResearch(input: KalaPeriodRulerResearchInput) {
  if (!input || !["varsha", "masa", "vara", "hora"].includes(input.component)) {
    throw new TypeError("Only Varsha, Masa, Vara and Hora Bala are supported by this adapter.");
  }
  if (typeof input.rulerId !== "string" || !input.rulerId.trim() || input.rulerId.length > 160) {
    throw new TypeError("A bounded resolved rulerId is required.");
  }
  const profile = input.convention;
  if (!profile || typeof profile.conventionId !== "string" ||
      !profile.conventionId.trim() || profile.conventionId.length > 160) {
    throw new TypeError("A bounded versioned Kala period-ruler conventionId is required.");
  }
  if (!Array.isArray(profile.sourceReferenceIds) ||
      profile.sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
    throw new TypeError("sourceReferenceIds must contain non-empty bounded IDs.");
  }
  if (!profile.scoresByRulerId || typeof profile.scoresByRulerId !== "object") {
    throw new TypeError("A ruler score table is required.");
  }
  const virupas = profile.scoresByRulerId[input.rulerId];
  if (!Number.isFinite(virupas) || virupas < 0) {
    throw new RangeError("The resolved ruler must have a finite non-negative convention score.");
  }

  return {
    algorithm: KALA_PERIOD_RULER_ALGORITHM,
    releaseStatus: KALA_PERIOD_RULER_RELEASE_STATUS,
    component: input.component,
    rulerId: input.rulerId,
    conventionId: profile.conventionId.trim(),
    virupas: Number(virupas.toFixed(8)),
    rupas: Number((virupas / 60).toFixed(8)),
    sourceReferenceIds: [...profile.sourceReferenceIds],
    warnings: [
      "Research-only Kala period-ruler adapter; the ruler is resolved by the caller and is not calculated here.",
      "The score table is convention-supplied and must be reviewed against the selected classical edition and regional calendar profile.",
      ...(profile.sourceReferenceIds.length === 0 ? ["No source reference is attached to the supplied convention."] : []),
    ],
  };
}

export function toKalaBalaPeriodRulerComponent(
  result: ReturnType<typeof calculateKalaPeriodRulerBalaResearch>,
): KalaBalaInputComponent {
  if (!result || result.releaseStatus !== "research_only" ||
      !["varsha", "masa", "vara", "hora"].includes(result.component) ||
      !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Kala period-ruler result is required.");
  }
  return {
    component: result.component,
    virupas: result.virupas,
    algorithmId: result.algorithm,
    conventionId: result.conventionId,
    sourceReferenceIds: [...new Set(result.sourceReferenceIds)],
  };
}
