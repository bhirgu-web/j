/**
 * Research-only Vimshottari Sookshma Dasha timeline.
 * Generates four nested levels from a complete theoretical Mahadasha.
 */
import { resolveVimshottariYearLengthDays } from "./vimshottari-conventions";
import {
  calculateVimshottariPratyantardashaPreview,
  type VimshottariPratyantardashaInput,
} from "./vimshottari-pratyantardasha";
import type { VimshottariLord } from "./vimshottari-antardasha";

export const VIMSHOTTARI_SOOKSHMA_ALGORITHM =
  "vimshottari-sookshma-proportional-120y-v1";
export const VIMSHOTTARI_SOOKSHMA_RELEASE_STATUS = "research_only" as const;
const DAY_MS = 86400000;
const LORDS: readonly { lord: VimshottariLord; years: number }[] = [
  { lord: "Ketu", years: 7 },
  { lord: "Venus", years: 20 },
  { lord: "Sun", years: 6 },
  { lord: "Moon", years: 10 },
  { lord: "Mars", years: 7 },
  { lord: "Rahu", years: 18 },
  { lord: "Jupiter", years: 16 },
  { lord: "Saturn", years: 19 },
  { lord: "Mercury", years: 17 },
];

export interface VimshottariSookshmaInput extends VimshottariPratyantardashaInput {}
export interface VimshottariSookshmaPeriod {
  mahadashaLord: VimshottariLord;
  antardashaLord: VimshottariLord;
  pratyantardashaLord: VimshottariLord;
  sookshmaLord: VimshottariLord;
  /** Visible interval after optional clipping. */
  startUtc: string;
  endUtc: string;
  /** Original complete interval, required for deeper Prana subdivision. */
  theoreticalStartUtc: string;
  theoreticalEndUtc: string;
  fullDurationDays: number;
  visibleDurationDays: number;
  yearLengthDays: number;
}

function parseUtc(value: string, field: string): number {
  if (typeof value !== "string") throw new TypeError(field + " must be an ISO-8601 UTC timestamp.");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) {
    throw new TypeError(field + " must be a valid ISO-8601 timestamp ending in Z.");
  }
  return date.getTime();
}

/** Generates Sookshma periods, clipping only after the complete nested timeline is built. */
export function calculateVimshottariSookshmaPreview(
  input: VimshottariSookshmaInput,
): {
  releaseStatus: typeof VIMSHOTTARI_SOOKSHMA_RELEASE_STATUS;
  algorithm: typeof VIMSHOTTARI_SOOKSHMA_ALGORITHM;
  mahadashaLord: VimshottariLord;
  yearLengthDays: number;
  periods: VimshottariSookshmaPeriod[];
  limitations: string[];
} {
  if (!input) throw new TypeError("A Mahadasha definition is required.");
  const yearLengthDays = resolveVimshottariYearLengthDays(input.yearLengthDays);
  const mdStart = parseUtc(input.mahadashaStartUtc, "Mahadasha start");
  const mdEnd = parseUtc(input.mahadashaEndUtc, "Mahadasha end");
  if (mdEnd <= mdStart) throw new RangeError("Mahadasha end must be after its start.");
  const clipStart = input.clipStartUtc ? parseUtc(input.clipStartUtc, "Clip start") : mdStart;
  const clipEnd = input.clipEndUtc ? parseUtc(input.clipEndUtc, "Clip end") : mdEnd;
  if (clipEnd <= clipStart) throw new RangeError("Clip end must be after clip start.");

  const pratyantardashas = calculateVimshottariPratyantardashaPreview({
    mahadashaLord: input.mahadashaLord,
    mahadashaStartUtc: input.mahadashaStartUtc,
    mahadashaEndUtc: input.mahadashaEndUtc,
    clipStartUtc: input.clipStartUtc,
    clipEndUtc: input.clipEndUtc,
    yearLengthDays,
  }).periods;
  const periods: VimshottariSookshmaPeriod[] = [];

  for (const pratyantardasha of pratyantardashas) {
    const pdStart = parseUtc(pratyantardasha.theoreticalStartUtc, "Pratyantardasha theoretical start");
    const pdEnd = parseUtc(pratyantardasha.theoreticalEndUtc, "Pratyantardasha theoretical end");
    const pdDays = (pdEnd - pdStart) / DAY_MS;
    const lordIndex = LORDS.findIndex((item) => item.lord === pratyantardasha.pratyantardashaLord);
    let cursor = pdStart;

    for (let offset = 0; offset < LORDS.length; offset++) {
      const subLord = LORDS[(lordIndex + offset) % LORDS.length];
      const fullDurationDays = pdDays * subLord.years / 120;
      const next = offset === LORDS.length - 1
        ? pdEnd
        : cursor + fullDurationDays * DAY_MS;
      const visibleStart = Math.max(cursor, clipStart);
      const visibleEnd = Math.min(next, clipEnd);
      if (visibleEnd > visibleStart) {
        periods.push({
          mahadashaLord: input.mahadashaLord,
          antardashaLord: pratyantardasha.antardashaLord,
          pratyantardashaLord: pratyantardasha.pratyantardashaLord,
          sookshmaLord: subLord.lord,
          startUtc: new Date(visibleStart).toISOString(),
          endUtc: new Date(visibleEnd).toISOString(),
          theoreticalStartUtc: new Date(cursor).toISOString(),
          theoreticalEndUtc: new Date(next).toISOString(),
          fullDurationDays,
          visibleDurationDays: (visibleEnd - visibleStart) / DAY_MS,
          yearLengthDays,
        });
      }
      cursor = next;
    }
  }

  return {
    releaseStatus: VIMSHOTTARI_SOOKSHMA_RELEASE_STATUS,
    algorithm: VIMSHOTTARI_SOOKSHMA_ALGORITHM,
    mahadashaLord: input.mahadashaLord,
    periods,
    yearLengthDays,
    limitations: [
      "Research-only nested Dasha date arithmetic; not enabled for customer-facing predictions.",
      "Requires a complete theoretical Mahadasha interval, not a birth-clipped balance.",
      `Uses proportional 120-year Vimshottari fractions and ${yearLengthDays}-day year convention.`,
      "No Prana Dasha, interpretation, remedial rules or regional calendar adjustments are implemented.",
      "Dates require independent validation against trusted traditional Jyotish references.",
    ],
  };
}
