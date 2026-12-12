export const STHANA_BALA_ALGORITHM = "shadbala-sthana-sourced-subcomponent-aggregation-research-v1";
export const STHANA_BALA_RELEASE_STATUS = "research_only" as const;

export const STHANA_BALA_COMPONENTS = [
  "uccha",
  "saptavargaja",
  "ojhayugma",
  "kendradi",
  "drekkana",
] as const;
export type SthanaBalaComponent = (typeof STHANA_BALA_COMPONENTS)[number];

export interface SthanaBalaInputComponent {
  component: SthanaBalaComponent;
  virupas: number;
  algorithmId: string;
  conventionId: string;
  sourceReferenceIds?: readonly string[];
}

export interface SthanaBalaResearchResult {
  algorithm: typeof STHANA_BALA_ALGORITHM;
  releaseStatus: typeof STHANA_BALA_RELEASE_STATUS;
  components: ReadonlyArray<SthanaBalaInputComponent>;
  totalVirupas: number;
  totalRupas: number;
  warnings: readonly string[];
}

/**
 * Aggregates the five traditional Sthana Bala subcomponents only after each
 * is supplied with its own algorithm and convention identifier. This module
 * does not invent missing subcomponent formulae or source conventions.
 */
export function aggregateSthanaBalaResearch(
  components: readonly SthanaBalaInputComponent[],
): SthanaBalaResearchResult {
  if (!Array.isArray(components)) throw new TypeError("Sthana Bala components must be an array.");
  const byName = new Map<SthanaBalaComponent, SthanaBalaInputComponent>();
  for (const item of components) {
    if (!item || !STHANA_BALA_COMPONENTS.includes(item.component)) {
      throw new TypeError("Every Sthana Bala component must use a supported component name.");
    }
    if (byName.has(item.component)) throw new TypeError("Duplicate Sthana Bala component: " + item.component);
    if (!Number.isFinite(item.virupas) || item.virupas < 0) {
      throw new RangeError("Sthana Bala component Virupas must be finite and non-negative.");
    }
    if (typeof item.algorithmId !== "string" || !item.algorithmId.trim() || item.algorithmId.length > 160) {
      throw new TypeError("Every Sthana Bala component requires a bounded algorithm ID.");
    }
    if (typeof item.conventionId !== "string" || !item.conventionId.trim() || item.conventionId.length > 160) {
      throw new TypeError("Every Sthana Bala component requires a bounded convention ID.");
    }
    if (item.sourceReferenceIds !== undefined && (!Array.isArray(item.sourceReferenceIds) ||
      item.sourceReferenceIds.some((id: unknown) => typeof id !== "string" || !id.trim() || id.length > 160))) {
      throw new TypeError("Sthana Bala source references must be non-empty bounded IDs.");
    }
    byName.set(item.component, {
      ...item,
      sourceReferenceIds: item.sourceReferenceIds ? [...item.sourceReferenceIds] : [],
    });
  }

  const missing = STHANA_BALA_COMPONENTS.filter((name) => !byName.has(name));
  if (missing.length) throw new TypeError("Missing Sthana Bala components: " + missing.join(", "));

  const ordered = STHANA_BALA_COMPONENTS.map((name) => byName.get(name)!);
  const totalVirupas = ordered.reduce((sum, item) => sum + item.virupas, 0);
  const warnings = [
    "Research-only aggregation: subcomponent values are supplied, not independently calculated here.",
    "No Sthana Bala result is approved until every subcomponent formula and convention is source-reviewed.",
    ...ordered.filter((item) => !item.sourceReferenceIds?.length).map((item) => "Missing source reference for " + item.component + "."),
  ];
  return {
    algorithm: STHANA_BALA_ALGORITHM,
    releaseStatus: STHANA_BALA_RELEASE_STATUS,
    components: ordered,
    totalVirupas,
    totalRupas: totalVirupas / 60,
    warnings,
  };
}
