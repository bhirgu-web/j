/**
 * Research-only Vimshottari Pratyantardasha timeline.
 * Builds on the full Mahadasha -> Antardasha sequence and clips only at output.
 */
import { resolveVimshottariYearLengthDays } from "./vimshottari-conventions";
import {
  calculateVimshottariAntardashaPreview,
  type VimshottariLord,
} from "./vimshottari-antardasha";

export const VIMSHOTTARI_PRATYANTARDASHA_ALGORITHM =
  "vimshottari-pratyantardasha-proportional-120y-v1";
export const VIMSHOTTARI_PRATYANTARDASHA_RELEASE_STATUS = "research_only" as const;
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

function parseUtc(value: string, field: string): number {
  if (typeof value !== "string") throw new TypeError(field + " must be an ISO-8601 UTC timestamp.");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) {
    throw new TypeError(field + " must be a valid ISO-8601 timestamp ending in Z.");
  }
  return date.getTime();
}

export interface VimshottariPratyantardashaInput {
  mahadashaLord: VimshottariLord;
  mahadashaStartUtc: string;
  mahadashaEndUtc: string;
  clipStartUtc?: string;
  clipEndUtc?: string;
  yearLengthDays?: number;
}

export interface VimshottariPratyantardashaPeriod {
  mahadashaLord: VimshottariLord;
  antardashaLord: VimshottariLord;
  pratyantardashaLord: VimshottariLord;
  startUtc: string;
  endUtc: string;
  theoreticalStartUtc: string;
  theoreticalEndUtc: string;
  fullDurationDays: number;
  visibleDurationDays: number;
  yearLengthDays: number;
}

/** Generates nested Pratyantardasha periods for one complete Mahadasha. */
export function calculateVimshottariPratyantardashaPreview(
  input: VimshottariPratyantardashaInput,
): {
  releaseStatus: typeof VIMSHOTTARI_PRATYANTARDASHA_RELEASE_STATUS;
  algorithm: typeof VIMSHOTTARI_PRATYANTARDASHA_ALGORITHM;
  mahadashaLord: VimshottariLord;
  yearLengthDays: number;
  periods: VimshottariPratyantardashaPeriod[];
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

  const antardashas = calculateVimshottariAntardashaPreview({
    mahadashaLord: input.mahadashaLord,
    mahadashaStartUtc: input.mahadashaStartUtc,
    mahadashaEndUtc: input.mahadashaEndUtc,
    yearLengthDays,
    clipStartUtc: input.clipStartUtc,
    clipEndUtc: input.clipEndUtc,
  }).periods;
  const periods: VimshottariPratyantardashaPeriod[] = [];

  for (const antardasha of antardashas) {
    const adStart = parseUtc(antardasha.theoreticalStartUtc, "Antardasha theoretical start");
    const adEnd = parseUtc(antardasha.theoreticalEndUtc, "Antardasha theoretical end");
    const adDays = (adEnd - adStart) / DAY_MS;
    const lordIndex = LORDS.findIndex((item) => item.lord === antardasha.antardashaLord);
    let cursor = adStart;

    for (let offset = 0; offset < LORDS.length; offset++) {
      const subLord = LORDS[(lordIndex + offset) % LORDS.length];
      const fullDurationDays = adDays * subLord.years / 120;
      const next = offset === LORDS.length - 1
        ? adEnd
        : cursor + fullDurationDays * DAY_MS;
      const visibleStart = Math.max(cursor, clipStart);
      const visibleEnd = Math.min(next, clipEnd);
      if (visibleEnd > visibleStart) {
        periods.push({
          mahadashaLord: input.mahadashaLord,
          antardashaLord: antardasha.antardashaLord,
          pratyantardashaLord: subLord.lord,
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
    releaseStatus: VIMSHOTTARI_PRATYANTARDASHA_RELEASE_STATUS,
    algorithm: VIMSHOTTARI_PRATYANTARDASHA_ALGORITHM,
    mahadashaLord: input.mahadashaLord,
    periods,
    yearLengthDays,
    limitations: [
      "Research-only date arithmetic; no customer-facing prediction is enabled.",
      "Requires a full theoretical Mahadasha interval; birth-clipped balance input is not supported.",
      `Uses ${yearLengthDays}-day years and proportional 120-year Vimshottari fractions.`,
      "Sub-periods are calculated hierarchically from the Antardasha's actual interval.",
      "No Sookshma/Prana periods, interpretation, or remedial rules are implemented.",
      "Calendar conventions and dates require independent validation against trusted Jyotish references.",
    ],
  };
}
