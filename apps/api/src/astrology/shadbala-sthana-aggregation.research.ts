/**
 * Research-only Sthana Bala aggregation contract.
 * Subcomponent formulas remain independently versioned and source-reviewed;
 * this module validates and sums supplied values without inventing them.
 */
import type { ShadbalaPlanet } from "./shadbala-aggregation.research";

export const STHANA_BALA_ALGORITHM = "shadbala-sthana-five-subcomponent-aggregation-v1";
export const STHANA_BALA_RELEASE_STATUS = "research_only" as const;
export const STHANA_BALA_SUBCOMPONENTS = [
  "uccha", "saptavargaja", "ojhayugma", "kendradi", "drekkana",
] as const;
export type SthanaBalaSubcomponent = (typeof STHANA_BALA_SUBCOMPONENTS)[number];

export interface SthanaBalaSubcomponentValue {
  virupas: number;
  algorithmId: string;
  sourceReferenceIds: string[];
  warnings?: string[];
}

export interface SthanaBalaResearchInput {
  planet: ShadbalaPlanet;
  subcomponents: Record<SthanaBalaSubcomponent, SthanaBalaSubcomponentValue>;
}

export function aggregateSthanaBalaResearch(input: SthanaBalaResearchInput) {
  if (!input || !["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"].includes(input.planet)) {
    throw new RangeError("A supported classical Shadbala planet is required.");
  }
  if (!input.subcomponents || typeof input.subcomponents !== "object") {
    throw new TypeError("All five Sthana Bala subcomponents are required.");
  }

  const values = {} as Record<SthanaBalaSubcomponent, SthanaBalaSubcomponentValue>;
  const missingSourceReferenceIds: SthanaBalaSubcomponent[] = [];
  const warnings: string[] = [];
  let totalVirupas = 0;

  for (const name of STHANA_BALA_SUBCOMPONENTS) {
    const value = input.subcomponents[name];
    if (!value || !Number.isFinite(value.virupas) || value.virupas < 0) {
      throw new RangeError(name + " virupas must be a finite non-negative value; component-specific maxima belong to its versioned scoring convention.");
    }
    if (typeof value.algorithmId !== "string" || !value.algorithmId.trim() || value.algorithmId.length > 160) {
      throw new TypeError(name + " requires a bounded algorithm identifier.");
    }
    if (!Array.isArray(value.sourceReferenceIds) ||
        value.sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
      throw new TypeError(name + " sourceReferenceIds must contain non-empty bounded IDs.");
    }
    if (value.warnings !== undefined &&
        (!Array.isArray(value.warnings) || value.warnings.some((warning) => typeof warning !== "string"))) {
      throw new TypeError(name + " warnings must be an array of strings.");
    }
    if (value.sourceReferenceIds.length === 0) missingSourceReferenceIds.push(name);
    if (value.warnings) warnings.push(...value.warnings);
    totalVirupas += value.virupas;
    values[name] = {
      virupas: value.virupas,
      algorithmId: value.algorithmId.trim(),
      sourceReferenceIds: [...value.sourceReferenceIds],
      ...(value.warnings ? { warnings: [...value.warnings] } : {}),
    };
  }

  const roundedTotal = Number(totalVirupas.toFixed(6));
  return {
    algorithm: STHANA_BALA_ALGORITHM,
    releaseStatus: STHANA_BALA_RELEASE_STATUS,
    planet: input.planet,
    subcomponents: values,
    totalVirupas: roundedTotal,
    totalRupas: Number((roundedTotal / 60).toFixed(6)),
    missingSourceReferenceIds,
    warnings,
    limitations: [
      "Aggregation only; no Uccha, Saptavargaja, Ojhayugma, Kendradi or Drekkana formula is calculated here.",
      "No universal maximum is imposed by this aggregator because component scoring ranges must be defined by their versioned classical convention.",
      "Missing source references are surfaced and do not imply classical approval.",
      "Research-only; this result is not a complete Shadbala calculation.",
    ],
  };
}


/**
 * Adapts the five-part Sthana result to the six-part Shadbala aggregator.
 * Missing source references remain explicit warnings; the adapter does not
 * upgrade research-only values or imply that the underlying formulas passed
 * practitioner review.
 */
export function toShadbalaSthanaComponentValue(result: ReturnType<typeof aggregateSthanaBalaResearch>) {
  if (!result || result.releaseStatus !== "research_only" || !Number.isFinite(result.totalVirupas)) {
    throw new TypeError("A valid research-only Sthana Bala result is required.");
  }
  const sourceReferenceIds = [...new Set(
    STHANA_BALA_SUBCOMPONENTS.flatMap((name) => result.subcomponents[name].sourceReferenceIds),
  )];
  return {
    virupas: result.totalVirupas,
    algorithmId: result.algorithm,
    sourceReferenceIds,
    warnings: [
      ...result.warnings,
      ...(result.missingSourceReferenceIds.length
        ? ["Missing source references for Sthana subcomponents: " + result.missingSourceReferenceIds.join(", ") + "."]
        : []),
      "Adapted from research-only Sthana Bala; this does not certify classical formula correctness.",
    ],
  };
}
