/**
 * Research-only, threshold-profile-driven combustion evaluator.
 * No traditional orb is hardcoded: caller must supply the exact convention,
 * per-planet threshold and source locator. Missing thresholds remain unknown.
 */
export const COMBUSTION_ALGORITHM = "sun-angular-separation-explicit-threshold-profile-v1";
export const COMBUSTION_RELEASE_STATUS = "research_only" as const;
export type CombustionPlanet = "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn";
export interface CombustionThreshold {
  maxSeparationDegrees: number;
  conventionId: string;
  sourceReferenceIds: string[];
}
export interface CombustionPlacement {
  planet: CombustionPlanet;
  longitudeDegrees: number;
}
export interface CombustionResult {
  planet: CombustionPlanet;
  angularSeparationDegrees: number;
  status: "combust" | "not_combust" | "unknown";
  thresholdDegrees: number | null;
  conventionId: string | null;
  sourceReferenceIds: string[];
}
function normalizeLongitude(value: number): number {
  return ((value % 360) + 360) % 360;
}
function separation(a: number, b: number): number {
  const delta = Math.abs(normalizeLongitude(a) - normalizeLongitude(b));
  return Math.min(delta, 360 - delta);
}
export function evaluateCombustionResearch(input: {
  sunLongitudeDegrees: number;
  placements: readonly CombustionPlacement[];
  thresholds: Partial<Record<CombustionPlanet, CombustionThreshold>>;
}): {
  algorithm: typeof COMBUSTION_ALGORITHM;
  releaseStatus: typeof COMBUSTION_RELEASE_STATUS;
  results: CombustionResult[];
  limitations: string[];
} {
  if (!input || !Number.isFinite(input.sunLongitudeDegrees)) throw new RangeError("Sun longitude must be finite.");
  if (!Array.isArray(input.placements) || !input.thresholds) throw new TypeError("Placements and threshold profile are required.");
  const seen = new Set<string>();
  const results = input.placements.map((placement) => {
    if (!placement || !["moon","mars","mercury","jupiter","venus","saturn"].includes(placement.planet)) {
      throw new RangeError("Unsupported combustion target planet.");
    }
    if (!Number.isFinite(placement.longitudeDegrees)) throw new RangeError("Planet longitude must be finite.");
    if (seen.has(placement.planet)) throw new RangeError("Duplicate combustion placement.");
    seen.add(placement.planet);
    const planet = placement.planet as CombustionPlanet;
    const threshold = input.thresholds[planet];
    if (!threshold) return {
      planet,
      angularSeparationDegrees: separation(input.sunLongitudeDegrees, placement.longitudeDegrees),
      status: "unknown" as const, thresholdDegrees: null, conventionId: null, sourceReferenceIds: [],
    };
    if (!Number.isFinite(threshold.maxSeparationDegrees) || threshold.maxSeparationDegrees < 0 || threshold.maxSeparationDegrees > 180) {
      throw new RangeError("Combustion threshold must be between 0 and 180 degrees.");
    }
    if (typeof threshold.conventionId !== "string" || !threshold.conventionId.trim()) throw new TypeError("Combustion conventionId is required.");
    if (!Array.isArray(threshold.sourceReferenceIds) || threshold.sourceReferenceIds.some((ref: string) => typeof ref !== "string" || !ref.trim())) {
      throw new TypeError("Combustion source references must be non-empty strings.");
    }
    const angularSeparationDegrees = separation(input.sunLongitudeDegrees, placement.longitudeDegrees);
    return {
      planet: placement.planet,
      angularSeparationDegrees,
      status: angularSeparationDegrees <= threshold.maxSeparationDegrees ? "combust" as const : "not_combust" as const,
      thresholdDegrees: threshold.maxSeparationDegrees,
      conventionId: threshold.conventionId,
      sourceReferenceIds: [...threshold.sourceReferenceIds],
    };
  });
  return {
    algorithm: COMBUSTION_ALGORITHM,
    releaseStatus: COMBUSTION_RELEASE_STATUS,
    results,
    limitations: [
      "Research-only evaluator; combustion orbs are supplied by an explicit convention profile and are not universal.",
      "No threshold is inferred when a planet's threshold is missing; status remains unknown.",
      "No retrograde, latitude, visibility, planetary war, or interpretive strength adjustment is applied.",
      "Source and practitioner approval are required before customer-facing judgement.",
    ],
  };
}
