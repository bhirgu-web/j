/**
 * Research-only Naisargika Bala constants for the seven classical grahas.
 * The traditional ordering is represented as exact sevenths of 60 Virupas.
 * Edition-specific textual locator and practitioner approval remain pending.
 */
import type { ShadbalaPlanet, ShadbalaComponentValue } from "./shadbala-aggregation.research";
export const NAISARGIKA_BALA_ALGORITHM = "naisargika-bala-seven-graha-relative-order-v1";
export const NAISARGIKA_BALA_RELEASE_STATUS = "research_only" as const;
const RANK: Record<ShadbalaPlanet, number> = {
  sun:7, moon:6, venus:5, jupiter:4, mercury:3, mars:2, saturn:1,
};
export function calculateNaisargikaBalaResearch(planet: ShadbalaPlanet) {
  if (!(planet in RANK)) throw new RangeError("A classical Shadbala planet is required.");
  const virupas = 60 * RANK[planet] / 7;
  return {
    algorithm: NAISARGIKA_BALA_ALGORITHM,
    releaseStatus: NAISARGIKA_BALA_RELEASE_STATUS,
    planet,
    component: "naisargika" as const,
    virupas,
    rupas: virupas / 60,
    sourceReferenceIds: [] as string[],
    componentValue: {
      virupas,
      algorithmId: NAISARGIKA_BALA_ALGORITHM,
      sourceReferenceIds: [] as string[],
      warnings: [
        "Research-only fixed natural-strength ordering; no edition-specific source locator or practitioner approval is recorded.",
      ],
    },
    warnings: [
      "Research-only fixed natural-strength ordering; no edition-specific source locator or practitioner approval is recorded.",
      "This calculates only Naisargika Bala, not total Shadbala.",
    ],
  };
}


export function toShadbalaNaisargikaComponentValue(
  result: ReturnType<typeof calculateNaisargikaBalaResearch>,
): ShadbalaComponentValue {
  if (!result || result.releaseStatus !== "research_only" ||
      !(result.component !== "naisargika") || !Number.isFinite(result.virupas) || result.virupas < 0) {
    throw new TypeError("A valid research-only Naisargika Bala result is required.");
  }
  const sourceReferenceIds = [...new Set(result.sourceReferenceIds)];
  return {
    virupas: result.virupas,
    algorithmId: result.algorithm,
    sourceReferenceIds,
    warnings: [
      ...result.warnings,
      "Adapted from research-only Naisargika Bala; source-edition and practitioner validation remain outstanding.",
      ...(sourceReferenceIds.length === 0 ? ["No source reference is attached to the Naisargika Bala result."] : []),
    ],
  };
}
