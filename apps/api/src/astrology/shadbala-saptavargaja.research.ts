/**
 * Research-only Saptavargaja Bala aggregation contract.
 * The seven-varga membership is explicit; dignity scoring is supplied by a
 * separately versioned convention and is deliberately not invented here.
 */
import type { ShadbalaPlanet } from "./shadbala-aggregation.research";

export const SAPTAVARGAJA_ALGORITHM = "sthana-saptavargaja-seven-varga-aggregation-v1";
export const SAPTAVARGAJA_RELEASE_STATUS = "research_only" as const;
export const SAPTAVARGAJA_VARGAS = [
  "D1", "D2", "D3", "D7", "D9", "D12", "D30",
] as const;
export type SaptavargajaVarga = (typeof SAPTAVARGAJA_VARGAS)[number];

export interface SaptavargajaVargaValue {
  virupas: number;
  dignityCode: string;
  algorithmId: string;
  sourceReferenceIds: string[];
  warnings?: string[];
}

export interface SaptavargajaResearchInput {
  planet: ShadbalaPlanet;
  conventionId: string;
  vargas: Record<SaptavargajaVarga, SaptavargajaVargaValue>;
}

export function calculateSaptavargajaBalaResearch(input: SaptavargajaResearchInput) {
  if (!input || !["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"].includes(input.planet)) {
    throw new RangeError("A supported classical Shadbala planet is required.");
  }
  if (typeof input.conventionId !== "string" || !input.conventionId.trim() || input.conventionId.length > 160) {
    throw new TypeError("A bounded versioned Saptavargaja conventionId is required.");
  }
  if (!input.vargas || typeof input.vargas !== "object") {
    throw new TypeError("All seven Saptavarga values are required.");
  }

  const values = {} as Record<SaptavargajaVarga, SaptavargajaVargaValue>;
  const missingSourceReferenceIds: SaptavargajaVarga[] = [];
  const warnings: string[] = [];
  let totalVirupas = 0;

  for (const varga of SAPTAVARGAJA_VARGAS) {
    const value = input.vargas[varga];
    if (!value || !Number.isFinite(value.virupas) || value.virupas < 0) {
      throw new RangeError(varga + " virupas must be a finite non-negative number.");
    }
    if (typeof value.dignityCode !== "string" || !value.dignityCode.trim() || value.dignityCode.length > 80) {
      throw new TypeError(varga + " requires a bounded dignityCode.");
    }
    if (typeof value.algorithmId !== "string" || !value.algorithmId.trim() || value.algorithmId.length > 160) {
      throw new TypeError(varga + " requires a bounded algorithm identifier.");
    }
    if (!Array.isArray(value.sourceReferenceIds) ||
        value.sourceReferenceIds.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 160)) {
      throw new TypeError(varga + " sourceReferenceIds must contain non-empty bounded IDs.");
    }
    if (value.warnings !== undefined &&
        (!Array.isArray(value.warnings) || value.warnings.some((warning) => typeof warning !== "string"))) {
      throw new TypeError(varga + " warnings must be an array of strings.");
    }
    if (value.sourceReferenceIds.length === 0) missingSourceReferenceIds.push(varga);
    if (value.warnings) warnings.push(...value.warnings);
    totalVirupas += value.virupas;
    values[varga] = {
      virupas: value.virupas,
      dignityCode: value.dignityCode.trim(),
      algorithmId: value.algorithmId.trim(),
      sourceReferenceIds: [...value.sourceReferenceIds],
      ...(value.warnings ? { warnings: [...value.warnings] } : {}),
    };
  }

  const roundedTotal = Number(totalVirupas.toFixed(6));
  return {
    algorithm: SAPTAVARGAJA_ALGORITHM,
    releaseStatus: SAPTAVARGAJA_RELEASE_STATUS,
    planet: input.planet,
    conventionId: input.conventionId.trim(),
    vargas: values,
    totalVirupas: roundedTotal,
    totalRupas: Number((roundedTotal / 60).toFixed(6)),
    missingSourceReferenceIds,
    warnings: [
      ...warnings,
      "Dignity-to-Virupa scoring is supplied by the named convention and is not independently derived in this aggregation module.",
      ...(missingSourceReferenceIds.length
        ? ["Missing source references for vargas: " + missingSourceReferenceIds.join(", ") + "."]
        : []),
    ],
    limitations: [
      "Seven-varga aggregation only; no dignity points are fabricated or inferred.",
      "Varga placements must come from the separately versioned and validated divisional-chart engine.",
      "The selected convention must define scoring for every dignityCode and each of the seven vargas.",
      "Research-only; not a complete Sthana Bala or Shadbala result.",
    ],
  };
}


/**
 * Adapter for the Sthana Bala five-part aggregation input.
 * Scoring remains owned by the supplied convention; this adapter only
 * preserves the seven-varga total and provenance.
 */
export function toSthanaSaptavargajaSubcomponentValue(
  result: ReturnType<typeof calculateSaptavargajaBalaResearch>,
) {
  if (!result || result.releaseStatus !== "research_only" || !Number.isFinite(result.totalVirupas)) {
    throw new TypeError("A valid research-only Saptavargaja result is required.");
  }
  const sourceReferenceIds = [...new Set(
    SAPTAVARGAJA_VARGAS.flatMap((varga) => result.vargas[varga].sourceReferenceIds),
  )];
  return {
    virupas: result.totalVirupas,
    algorithmId: result.algorithm,
    sourceReferenceIds,
    warnings: [
      ...result.warnings,
      ...(result.missingSourceReferenceIds.length
        ? ["Missing source references for Saptavargaja vargas: " + result.missingSourceReferenceIds.join(", ") + "."]
        : []),
      "Adapted from research-only Saptavargaja scoring supplied by convention; not practitioner-certified.",
    ],
  };
}
