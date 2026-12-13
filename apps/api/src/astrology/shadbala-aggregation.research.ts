/**
 * Research-only Shadbala aggregation contract.
 * Component calculation is deliberately separated from aggregation: each
 * upstream calculator must provide non-negative virupas and provenance.
 * This module never fabricates Sthana/Dig/Kala/Cheshta/Naisargika/Drik values.
 */
export const SHADBALA_ALGORITHM = "shadbala-six-component-virupa-aggregation-v1";
export const SHADBALA_RELEASE_STATUS = "research_only" as const;
export const SHADBALA_COMPONENTS = [
  "sthana", "dig", "kala", "cheshta", "naisargika", "drik",
] as const;
export type ShadbalaComponent = (typeof SHADBALA_COMPONENTS)[number];
export type ShadbalaPlanet = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn";

export interface ShadbalaComponentValue {
  virupas: number;
  algorithmId: string;
  sourceReferenceIds: string[];
  warnings?: string[];
}

export interface ShadbalaPlanetInput {
  planet: ShadbalaPlanet;
  components: Record<ShadbalaComponent, ShadbalaComponentValue>;
  minimumRequiredVirupas?: number;
}

export interface ShadbalaResult {
  algorithm: typeof SHADBALA_ALGORITHM;
  releaseStatus: typeof SHADBALA_RELEASE_STATUS;
  planet: ShadbalaPlanet;
  components: Record<ShadbalaComponent, ShadbalaComponentValue & { rupas: number }>;
  totalVirupas: number;
  totalRupas: number;
  minimumRequiredVirupas: number | null;
  meetsSuppliedMinimum: boolean | null;
  missingSourceReferenceIds: string[];
  warnings: string[];
  limitations: string[];
}

export function aggregateShadbalaResearch(input: ShadbalaPlanetInput): ShadbalaResult {
  if (!input || !["sun","moon","mars","mercury","jupiter","venus","saturn"].includes(input.planet)) {
    throw new RangeError("A supported classical planet is required.");
  }
  if (!input.components || typeof input.components !== "object" || Array.isArray(input.components)) {
    throw new TypeError("All six Shadbala components are required.");
  }
  const suppliedKeys = Object.keys(input.components).sort();
  const expectedKeys = [...SHADBALA_COMPONENTS].sort();
  if (suppliedKeys.length !== expectedKeys.length ||
      suppliedKeys.some((key, index) => key !== expectedKeys[index])) {
    throw new TypeError("Exactly the six supported Shadbala component keys are required.");
  }
  const components = {} as ShadbalaResult["components"];
  const missingSourceReferenceIds: string[] = [];
  const warnings: string[] = [];
  let totalVirupas = 0;
  for (const component of SHADBALA_COMPONENTS) {
    const value = input.components[component];
    if (!value || !Number.isFinite(value.virupas) || (component !== "drik" && value.virupas < 0)) {
      throw new RangeError(component + (component === "drik" ? " virupas must be finite." : " virupas must be a finite non-negative number."));
    }
    if (typeof value.algorithmId !== "string" || value.algorithmId.trim().length === 0 || value.algorithmId.length > 160) {
      throw new TypeError(component + " requires a non-empty algorithm identifier of at most 160 characters.");
    }
    const algorithmId = value.algorithmId.trim();
    if (!Array.isArray(value.sourceReferenceIds) || value.sourceReferenceIds.length > 50) {
      throw new TypeError(component + " sourceReferenceIds must be an array.");
    }
    const normalizedRefs = value.sourceReferenceIds.map((ref) => {
      if (typeof ref !== "string" || ref.trim().length === 0 || ref.length > 200) {
        throw new TypeError(component + " source references must be non-empty bounded strings.");
      }
      return ref.trim();
    });
    if (new Set(normalizedRefs).size !== normalizedRefs.length) {
      throw new TypeError(component + " source references must not contain duplicates.");
    }
    if (value.warnings !== undefined) {
      if (!Array.isArray(value.warnings) || value.warnings.length > 50 ||
          value.warnings.some((warning) => typeof warning !== "string" || !warning.trim() || warning.length > 500)) {
        throw new TypeError(component + " warnings must be non-empty bounded strings.");
      }
      warnings.push(...value.warnings);
    }
    if (normalizedRefs.length === 0) missingSourceReferenceIds.push(component);
    totalVirupas += value.virupas;
    if (!Number.isFinite(totalVirupas)) {
      throw new RangeError("The combined Shadbala total must remain finite.");
    }
    components[component] = {
      virupas: value.virupas,
      rupas: value.virupas / 60,
      algorithmId,
      sourceReferenceIds: normalizedRefs,
      ...(value.warnings ? { warnings: [...value.warnings] } : {}),
    };
  }
  const minimum = input.minimumRequiredVirupas;
  if (minimum !== undefined && (!Number.isFinite(minimum) || minimum < 0)) {
    throw new RangeError("minimumRequiredVirupas must be finite and non-negative.");
  }
  const roundedTotal = Number(totalVirupas.toFixed(6));
  return {
    algorithm: SHADBALA_ALGORITHM,
    releaseStatus: SHADBALA_RELEASE_STATUS,
    planet: input.planet,
    components,
    totalVirupas: roundedTotal,
    totalRupas: Number((roundedTotal / 60).toFixed(6)),
    minimumRequiredVirupas: minimum ?? null,
    meetsSuppliedMinimum: minimum === undefined ? null : roundedTotal >= minimum,
    missingSourceReferenceIds,
    warnings,
    limitations: [
      "Aggregation only: component values must come from independently implemented and validated calculators.",
      "Drik Bala may be negative; all other Shadbala components must be non-negative.",
      "No classical minimum-strength threshold is assumed; comparison is available only when an explicitly sourced threshold is supplied.",
      "Source references and algorithm identifiers are recorded per component; missing references are surfaced, not hidden.",
      "Research-only. No dignity, prediction, or remedy conclusion is inferred from the total.",
    ],
  };
}
