/**
 * Explicit provenance builder for the research Kundli calculation pipeline.
 *
 * Existing coordinate-only preview calls remain backward compatible and do
 * not acquire fabricated local-time or place provenance. Callers that have
 * resolved the original wall-clock input and place record can opt into this
 * validated envelope and pass it to dependent research calculators.
 */
import {
  validateCalculationProvenance,
  type CalculationProvenance,
  type LocalCivilInput,
  type CalculationLocation,
} from "./calculation-contract";
import { findCalculationProfile, toCalculationProfile } from "./calculation-profile.registry";
import { KUNDLI_ENGINE_VERSION, AYANAMSHA_ALGORITHM, HOUSE_SYSTEM } from "./kundli-calculation";

export interface KundliProvenanceInput {
  calculationId: string;
  utcInstant: string;
  localInput: LocalCivilInput;
  location: CalculationLocation;
  generatedAtUtc: string;
}

export function buildKundliCalculationProvenance(
  input: KundliProvenanceInput,
): CalculationProvenance {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Explicit Kundli provenance input is required.");
  }
  const registered = findCalculationProfile("kundli", "kundli-lahiri-research", "1.0.0");
  if (!registered) throw new TypeError("The requested versioned Kundli research profile is not registered.");

  return validateCalculationProvenance({
    calculationId: input.calculationId,
    schemaVersion: "1.0.0",
    calculationVersion: KUNDLI_ENGINE_VERSION,
    profile: toCalculationProfile(registered),
    utcInstant: input.utcInstant,
    localInput: { ...input.localInput },
    location: { ...input.location },
    provider: { name: "astronomy-engine", version: "2.1.19" },
    conventions: {
      zodiac: "sidereal",
      ayanamsha: AYANAMSHA_ALGORITHM,
      ayanamshaVersion: "research-v2",
      lunarNode: "mean",
      houseSystem: HOUSE_SYSTEM,
      boundaryPolicy: "exact-boundary-policy-required",
      roundingPolicy: "retain-full-precision-internally",
    },
    warnings: ["Research-only Kundli provenance; not approved for customer-facing calculations."],
    limitations: [
      "The profile uses a preliminary linearized Lahiri ayanamsha and requires independent validation.",
      "The supplied location and original local civil time must come from a verified place and birth-input resolution workflow.",
      "This provenance envelope does not calculate sunrise, sunset, or Shadbala scores.",
    ],
    generatedAtUtc: input.generatedAtUtc,
  });
}
