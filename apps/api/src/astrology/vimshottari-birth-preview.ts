/**
 * Research-only integrated Vimshottari birth preview.
 *
 * Reconstructs the full theoretical starting Mahadasha interval, then feeds
 * that interval into all nested generators while clipping visible output at birth.
 */
import {
  calculateVimshottariMahadashaPreview,
  type VimshottariMahadashaPeriod,
} from "./vimshottari-dasha";
import { calculateVimshottariAntardashaPreview } from "./vimshottari-antardasha";
import { calculateVimshottariPratyantardashaPreview } from "./vimshottari-pratyantardasha";
import { calculateVimshottariSookshmaPreview } from "./vimshottari-sookshma";

export const VIMSHOTTARI_BIRTH_PREVIEW_ALGORITHM =
  "vimshottari-birth-nested-preview-v1";
export const VIMSHOTTARI_BIRTH_PREVIEW_RELEASE_STATUS = "research_only" as const;

export interface VimshottariBirthPreviewInput {
  birthUtc: string;
  siderealMoonLongitudeDegrees: number;
  yearLengthDays?: number;
}

export interface VimshottariBirthPreview {
  releaseStatus: typeof VIMSHOTTARI_BIRTH_PREVIEW_RELEASE_STATUS;
  algorithm: typeof VIMSHOTTARI_BIRTH_PREVIEW_ALGORITHM;
  birthUtc: string;
  startingMahadasha: VimshottariMahadashaPeriod;
  antardashaPeriods: ReturnType<typeof calculateVimshottariAntardashaPreview>["periods"];
  pratyantardashaPeriods: ReturnType<typeof calculateVimshottariPratyantardashaPreview>["periods"];
  sookshmaPeriods: ReturnType<typeof calculateVimshottariSookshmaPreview>["periods"];
  yearLengthDays: number;
  limitations: string[];
}

/** Builds the birth-current Mahadasha and its nested levels, visible from birth onward. */
export function calculateVimshottariBirthPreview(
  input: VimshottariBirthPreviewInput,
): VimshottariBirthPreview {
  const mahadasha = calculateVimshottariMahadashaPreview(input);
  const current = mahadasha.periods[0];
  const interval = {
    mahadashaLord: current.lord,
    mahadashaStartUtc: current.theoreticalStartUtc,
    mahadashaEndUtc: current.theoreticalEndUtc,
    clipStartUtc: mahadasha.birthUtc,
    clipEndUtc: current.theoreticalEndUtc,
    yearLengthDays: mahadasha.yearLengthDays,
  };

  const antardashaPeriods = calculateVimshottariAntardashaPreview(interval).periods;
  const pratyantardashaPeriods = calculateVimshottariPratyantardashaPreview(interval).periods;
  const sookshmaPeriods = calculateVimshottariSookshmaPreview(interval).periods;

  return {
    releaseStatus: VIMSHOTTARI_BIRTH_PREVIEW_RELEASE_STATUS,
    algorithm: VIMSHOTTARI_BIRTH_PREVIEW_ALGORITHM,
    birthUtc: mahadasha.birthUtc,
    startingMahadasha: current,
    antardashaPeriods,
    pratyantardashaPeriods,
    sookshmaPeriods,
    yearLengthDays: mahadasha.yearLengthDays,
    limitations: [
      "Research-only integrated birth Dasha preview; not exposed through customer APIs or UI.",
      "Nested periods cover only the birth-current Mahadasha, clipped from birth to its theoretical end.",
      `Uses ${mahadasha.yearLengthDays}-day year and proportional 120-year Vimshottari fractions.`,
      "Input sidereal Moon longitude and ayanamsa must be independently validated.",
      "Calendar conventions, traditional boundary rules and predictions require independent Jyotish review.",
      "Prana Dasha, interpretation, yogas, aspects and remedial recommendations are not included.",
    ],
  };
}
