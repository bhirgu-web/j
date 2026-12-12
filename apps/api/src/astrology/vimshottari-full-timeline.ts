/**
 * Research-only complete Vimshottari timeline with nested periods through Prana.
 * The full theoretical Mahadasha windows are retained for reproducible nesting.
 */
import { calculateVimshottariMahadashaPreview } from "./vimshottari-dasha";
import { calculateVimshottariAntardashaPreview } from "./vimshottari-antardasha";
import { calculateVimshottariPratyantardashaPreview } from "./vimshottari-pratyantardasha";
import { calculateVimshottariSookshmaPreview } from "./vimshottari-sookshma";
import { calculateVimshottariPranaPreview } from "./vimshottari-prana";

export const VIMSHOTTARI_FULL_TIMELINE_ALGORITHM = "vimshottari-full-nested-timeline-through-prana-v2";
export const VIMSHOTTARI_FULL_TIMELINE_RELEASE_STATUS = "research_only" as const;

export interface VimshottariFullTimelineInput {
  birthUtc: string;
  siderealMoonLongitudeDegrees: number;
  yearLengthDays?: number;
}

export interface VimshottariFullTimelinePeriod {
  mahadasha: ReturnType<typeof calculateVimshottariMahadashaPreview>["periods"][number];
  antardashaPeriods: ReturnType<typeof calculateVimshottariAntardashaPreview>["periods"];
  pratyantardashaPeriods: ReturnType<typeof calculateVimshottariPratyantardashaPreview>["periods"];
  sookshmaPeriods: ReturnType<typeof calculateVimshottariSookshmaPreview>["periods"];
  pranaPeriods: ReturnType<typeof calculateVimshottariPranaPreview>["periods"];
}

export interface VimshottariFullTimeline {
  releaseStatus: typeof VIMSHOTTARI_FULL_TIMELINE_RELEASE_STATUS;
  algorithm: typeof VIMSHOTTARI_FULL_TIMELINE_ALGORITHM;
  birthUtc: string;
  startingLord: string;
  periods: VimshottariFullTimelinePeriod[];
  yearLengthDays: number;
  totals: { mahadasha: number; antardasha: number; pratyantardasha: number; sookshma: number; prana: number };
  limitations: string[];
}

export function calculateVimshottariFullTimeline(input: VimshottariFullTimelineInput): VimshottariFullTimeline {
  const mahadasha = calculateVimshottariMahadashaPreview(input);
  const periods = mahadasha.periods.map((md) => {
    const interval = {
      mahadashaLord: md.lord,
      mahadashaStartUtc: md.theoreticalStartUtc,
      mahadashaEndUtc: md.theoreticalEndUtc,
      yearLengthDays: mahadasha.yearLengthDays,
    };
    const antardashaPeriods = calculateVimshottariAntardashaPreview(interval).periods;
    const pratyantardashaPeriods = calculateVimshottariPratyantardashaPreview(interval).periods;
    const sookshmaPeriods = calculateVimshottariSookshmaPreview(interval).periods;
    const pranaPeriods = sookshmaPeriods.flatMap((period) =>
      calculateVimshottariPranaPreview({
        mahadashaLord: period.mahadashaLord,
        antardashaLord: period.antardashaLord,
        pratyantardashaLord: period.pratyantardashaLord,
        sookshmaLord: period.sookshmaLord,
        sookshmaStartUtc: period.theoreticalStartUtc,
        sookshmaEndUtc: period.theoreticalEndUtc,
        yearLengthDays: interval.yearLengthDays,
      }).periods,
    );
    return { mahadasha: md, antardashaPeriods, pratyantardashaPeriods, sookshmaPeriods, pranaPeriods };
  });

  return {
    releaseStatus: VIMSHOTTARI_FULL_TIMELINE_RELEASE_STATUS,
    algorithm: VIMSHOTTARI_FULL_TIMELINE_ALGORITHM,
    birthUtc: mahadasha.birthUtc,
    startingLord: mahadasha.startingLord,
    periods,
    yearLengthDays: mahadasha.yearLengthDays,
    totals: {
      mahadasha: periods.length,
      antardasha: periods.reduce((sum, item) => sum + item.antardashaPeriods.length, 0),
      pratyantardasha: periods.reduce((sum, item) => sum + item.pratyantardashaPeriods.length, 0),
      sookshma: periods.reduce((sum, item) => sum + item.sookshmaPeriods.length, 0),
      prana: periods.reduce((sum, item) => sum + item.pranaPeriods.length, 0),
    },
    limitations: [
      "Research-only full Vimshottari timeline; not exposed through customer APIs or UI.",
      "The first Mahadasha includes its full theoretical interval, including the portion before birth; use the birth preview for birth-clipped output.",
      `Uses ${mahadasha.yearLengthDays}-day years and proportional 120-year Vimshottari fractions.`,
      "Ayanamsha, Moon longitude, calendar conventions and nested boundary rules require independent Jyotish validation.",
      "Prana periods are expanded for every Sookshma interval; interpretive predictions, yogas, aspects and remedial recommendations are not included.",
    ],
  };
}
