/**
 * Explicit readiness contract for six-component Shadbala.
 *
 * This module deliberately does not calculate or aggregate Bala. It reports
 * missing prerequisites so callers cannot mistake one available component
 * for a complete six-component result.
 */
import type { ShadbalaPlanet } from "./shadbala-aggregation.research";

export const SHADBALA_READINESS_COMPONENTS = [
  "sthana", "dig", "kala", "cheshta", "naisargika", "drik",
] as const;
export type ShadbalaReadinessComponent = (typeof SHADBALA_READINESS_COMPONENTS)[number];

const CLASSICAL_PLANETS: readonly ShadbalaPlanet[] = [\n  "sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn",\n];\n\nconst REQUIREMENTS: Record<ShadbalaReadinessComponent, string[]> = {
  sthana: [
    "A versioned, practitioner-reviewed Sthana Bala scoring convention.",
    "Validated Uccha, Saptavargaja, Ojhayugma, Kendradi and Drekkana inputs with source provenance.",
  ],
  dig: [
    "A versioned, source-backed directional-strength scoring convention.",
    "Validated planetary directional reference positions and required house/bhava inputs.",
  ],
  kala: [
    "Original local civil birth date/time and IANA timezone with verified UTC offset.",
    "Validated sunrise/sunset and required day/night temporal inputs.",
    "A reviewed convention for all eight Kala Bala subcomponents.",
  ],
  cheshta: [
    "Validated planet-specific apparent motion and the selected Cheshta convention.",
    "A reviewed special-case profile for bodies whose motion is not handled by the generic formula.",
  ],
  naisargika: [
    "An edition-specific source locator and practitioner approval for the natural-strength values.",
  ],
  drik: [
    "Validated aspect strengths for every contributing graha.",
    "A source-backed, versioned benefic/malefic weighting convention.",
  ],
};

export interface ShadbalaReadinessResearch {
  releaseStatus: "research_only";
  planet: ShadbalaPlanet;
  status: "not_calculated";
  isComplete: false;
  components: Record<ShadbalaReadinessComponent, {
    status: "blocked";
    missingRequirements: string[];
  }>;
  missingComponents: ShadbalaReadinessComponent[];
  warnings: string[];
  totalVirupas: null;
  totalRupas: null;
}

export function buildShadbalaReadinessResearch(
  planet: ShadbalaPlanet,
): ShadbalaReadinessResearch {
  if (!SHADBALA_READINESS_COMPONENTS.includes(planet as ShadbalaPlanet)) {
    if (!["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"].includes(planet)) {
      throw new RangeError("A supported classical Shadbala planet is required.");
    }
  }
  const components = Object.fromEntries(
    SHADBALA_READINESS_COMPONENTS.map((component) => [
      component,
      { status: "blocked" as const, missingRequirements: [...REQUIREMENTS[component]] },
    ]),
  ) as ShadbalaReadinessResearch["components"];
  return {
    releaseStatus: "research_only",
    planet,
    status: "not_calculated",
    isComplete: false,
    components,
    missingComponents: [...SHADBALA_READINESS_COMPONENTS],
    warnings: [
      "No Shadbala component total is emitted until all six component calculations pass their own input, convention and provenance validation.",
      "Readiness is not a strength score and must not be interpreted as a prediction.",
    ],
    totalVirupas: null,
    totalRupas: null,
  };
}
