import type { ShadbalaComponentValue } from "./shadbala-aggregation.research";

export const KALA_BALA_ALGORITHM = "shadbala-kala-sourced-subcomponent-aggregation-research-v1";
export const KALA_BALA_RELEASE_STATUS = "research_only" as const;

export const KALA_BALA_COMPONENTS = [
  "nathonnata",
  "paksha",
  "tribhaga",
  "varsha",
  "masa",
  "vara",
  "hora",
  "ayana",
] as const;
export type KalaBalaComponent = (typeof KALA_BALA_COMPONENTS)[number];

export interface KalaBalaInputComponent {
  component: KalaBalaComponent;
  virupas: number;
  algorithmId: string;
  conventionId: string;
  sourceReferenceIds?: readonly string[];
}

export interface KalaBalaResearchResult {
  algorithm: typeof KALA_BALA_ALGORITHM;
  releaseStatus: typeof KALA_BALA_RELEASE_STATUS;
  components: ReadonlyArray<KalaBalaInputComponent>;
  totalVirupas: number;
  totalRupas: number;
  warnings: readonly string[];
}

/**
 * Aggregates the eight named Kala Bala subcomponents only when each is supplied
 * with its own algorithm and convention. No subcomponent formula is inferred.
 */
export function aggregateKalaBalaResearch(
  components: readonly KalaBalaInputComponent[],
): KalaBalaResearchResult {
  if (!Array.isArray(components)) throw new TypeError("Kala Bala components must be an array.");
  const byName = new Map<KalaBalaComponent, KalaBalaInputComponent>();
  for (const item of components) {
    if (!item || !KALA_BALA_COMPONENTS.includes(item.component)) {
      throw new TypeError("Every Kala Bala component must use a supported component name.");
    }
    if (byName.has(item.component)) throw new TypeError("Duplicate Kala Bala component: " + item.component);
    if (!Number.isFinite(item.virupas) || item.virupas < 0) {
      throw new RangeError("Kala Bala component Virupas must be finite and non-negative.");
    }
    if (typeof item.algorithmId !== "string" || !item.algorithmId.trim() || item.algorithmId.length > 160) {
      throw new TypeError("Every Kala Bala component requires a bounded algorithm ID.");
    }
    if (typeof item.conventionId !== "string" || !item.conventionId.trim() || item.conventionId.length > 160) {
      throw new TypeError("Every Kala Bala component requires a bounded convention ID.");
    }
    if (item.sourceReferenceIds !== undefined && (!Array.isArray(item.sourceReferenceIds) ||
      item.sourceReferenceIds.some((id: unknown) => typeof id !== "string" || !id.trim() || id.length > 160))) {
      throw new TypeError("Kala Bala source references must be non-empty bounded IDs.");
    }
    const sourceIds = (item.sourceReferenceIds ?? []).map((id: string) => id.trim());
    if (new Set(sourceIds).size !== sourceIds.length) {
      throw new TypeError("Kala Bala source references must not contain duplicates.");
    }
    byName.set(item.component, {
      ...item,
      sourceReferenceIds: sourceIds,
    });
  }
  const missing = KALA_BALA_COMPONENTS.filter((name) => !byName.has(name));
  if (missing.length) throw new TypeError("Missing Kala Bala components: " + missing.join(", "));
  const ordered = KALA_BALA_COMPONENTS.map((name) => byName.get(name)!);
  const totalVirupas = ordered.reduce((sum, item) => sum + item.virupas, 0);
  if (!Number.isFinite(totalVirupas)) {
    throw new RangeError("Combined Kala Bala total must remain finite.");
  }
  return {
    algorithm: KALA_BALA_ALGORITHM,
    releaseStatus: KALA_BALA_RELEASE_STATUS,
    components: ordered,
    totalVirupas,
    totalRupas: totalVirupas / 60,
    warnings: [
      "Research-only aggregation: Kala Bala subcomponent values are supplied, not independently calculated here.",
      "Source editions, regional conventions and practitioner approval are required before authoritative use.",
      ...ordered.filter((item) => !item.sourceReferenceIds?.length).map((item) => "Missing source reference for " + item.component + "."),
    ],
  };
}


/**
 * Adapts the complete eight-part Kala Bala result to the six-part Shadbala
 * contract. Missing source references remain in warnings; research status
 * is preserved and no classical approval is inferred.
 */
export function toShadbalaKalaComponentValue(
  result: KalaBalaResearchResult,
): ShadbalaComponentValue {
  if (!result || result.algorithm !== KALA_BALA_ALGORITHM ||
      result.releaseStatus !== "research_only" ||
      !Number.isFinite(result.totalVirupas) || result.totalVirupas < 0 ||
      !Number.isFinite(result.totalRupas) || result.totalRupas < 0 ||
      !Array.isArray(result.components) ||
      result.components.length !== KALA_BALA_COMPONENTS.length ||
      new Set(result.components.map((item) => item?.component)).size !== KALA_BALA_COMPONENTS.length ||
      !KALA_BALA_COMPONENTS.every((name) => result.components.some((item) => item?.component === name))) {
    throw new TypeError("A complete research-only Kala Bala result is required.");
  }
  for (const item of result.components) {
    if (!item || !KALA_BALA_COMPONENTS.includes(item.component) ||
        !Number.isFinite(item.virupas) || item.virupas < 0 ||
        typeof item.algorithmId !== "string" || !item.algorithmId.trim() ||
        typeof item.conventionId !== "string" || !item.conventionId.trim() ||
        (item.sourceReferenceIds !== undefined && (!Array.isArray(item.sourceReferenceIds) ||
          item.sourceReferenceIds.some((id: string) => typeof id !== "string" || !id.trim() || id.length > 160) ||
          new Set(item.sourceReferenceIds).size !== item.sourceReferenceIds.length))) {
      throw new TypeError("Every Kala Bala component must retain valid values and provenance.");
    }
  }
  const recomputedTotal = result.components.reduce((sum, item) => sum + item.virupas, 0);
  if (Math.abs(recomputedTotal - result.totalVirupas) > 1e-8 ||
      Math.abs(result.totalRupas - recomputedTotal / 60) > 1e-8) {
    throw new RangeError("Kala Bala totals must equal the sum of the eight supplied components.");
  }
  const sourceReferenceIds = [...new Set(
    result.components.flatMap((item) => item.sourceReferenceIds ?? []),
  )];
  return {
    virupas: result.totalVirupas,
    algorithmId: result.algorithm,
    sourceReferenceIds,
    warnings: [
      ...result.warnings,
      "Adapted from research-only eight-part Kala Bala; component formula and tradition approval remain outstanding.",
    ],
  };
}
