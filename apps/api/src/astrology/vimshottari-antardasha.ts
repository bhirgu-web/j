/**
 * Research-only Vimshottari Antardasha period generator.
 * The supplied Mahadasha boundaries must represent the FULL Mahadasha,
 * not a birth-clipped balance. Output is clipped to the requested window.
 */
export const VIMSHOTTARI_ANTARDASHA_ALGORITHM = "vimshottari-antardasha-proportional-120y-v1";
export const VIMSHOTTARI_ANTARDASHA_RELEASE_STATUS = "research_only" as const;
import { resolveVimshottariYearLengthDays } from "./vimshottari-conventions";
const DAY_MS = 86400000;
const DASHA_YEARS = [
  { lord: "Ketu", years: 7 },
  { lord: "Venus", years: 20 },
  { lord: "Sun", years: 6 },
  { lord: "Moon", years: 10 },
  { lord: "Mars", years: 7 },
  { lord: "Rahu", years: 18 },
  { lord: "Jupiter", years: 16 },
  { lord: "Saturn", years: 19 },
  { lord: "Mercury", years: 17 },
] as const;

export type VimshottariLord = (typeof DASHA_YEARS)[number]["lord"];

export interface VimshottariAntardashaInput {
  mahadashaLord: VimshottariLord;
  mahadashaStartUtc: string;
  mahadashaEndUtc: string;
  clipStartUtc?: string;
  clipEndUtc?: string;
  yearLengthDays?: number;
}

export interface VimshottariAntardashaPeriod {
  mahadashaLord: VimshottariLord;
  antardashaLord: VimshottariLord;
  startUtc: string;
  endUtc: string;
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

/** Generates the nine Antardashas in Vimshottari order for one full Mahadasha. */
export function calculateVimshottariAntardashaPreview(
  input: VimshottariAntardashaInput,
): {
  releaseStatus: typeof VIMSHOTTARI_ANTARDASHA_RELEASE_STATUS;
  algorithm: typeof VIMSHOTTARI_ANTARDASHA_ALGORITHM;
  mahadashaLord: VimshottariLord;
  yearLengthDays: number;
  periods: VimshottariAntardashaPeriod[];
  limitations: string[];
} {
  if (!input) throw new TypeError("A Mahadasha definition is required.");
  const mdIndex = DASHA_YEARS.findIndex((item) => item.lord === input.mahadashaLord);
  if (mdIndex < 0) throw new TypeError("Unknown Vimshottari Mahadasha lord.");
  const mdStart = parseUtc(input.mahadashaStartUtc, "Mahadasha start");
  const mdEnd = parseUtc(input.mahadashaEndUtc, "Mahadasha end");
  if (mdEnd <= mdStart) throw new RangeError("Mahadasha end must be after its start.");
  const clipStart = input.clipStartUtc ? parseUtc(input.clipStartUtc, "Clip start") : mdStart;
  const clipEnd = input.clipEndUtc ? parseUtc(input.clipEndUtc, "Clip end") : mdEnd;
  if (clipEnd <= clipStart) throw new RangeError("Clip end must be after clip start.");

  const yearLengthDays = resolveVimshottariYearLengthDays(input.yearLengthDays);
  const md = DASHA_YEARS[mdIndex];
  const expectedDays = md.years * yearLengthDays;
  const actualDays = (mdEnd - mdStart) / DAY_MS;
  if (Math.abs(actualDays - expectedDays) > 0.00002) {
    throw new RangeError("Mahadasha interval must match its selected yearLengthDays convention.");
  }

  const periods: VimshottariAntardashaPeriod[] = [];
  let cursor = mdStart;
  for (let offset = 0; offset < DASHA_YEARS.length; offset++) {
    const subLord = DASHA_YEARS[(mdIndex + offset) % DASHA_YEARS.length];
    const fullDurationDays = md.years * subLord.years / 120 * yearLengthDays;
    const next = offset === DASHA_YEARS.length - 1 ? mdEnd : cursor + fullDurationDays * DAY_MS;
    const visibleStart = Math.max(cursor, clipStart);
    const visibleEnd = Math.min(next, clipEnd);
    if (visibleEnd > visibleStart) {
      periods.push({
        mahadashaLord: md.lord,
        antardashaLord: subLord.lord,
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

  return {
    releaseStatus: VIMSHOTTARI_ANTARDASHA_RELEASE_STATUS,
    algorithm: VIMSHOTTARI_ANTARDASHA_ALGORITHM,
    mahadashaLord: md.lord,
    periods,
    yearLengthDays,
    limitations: [
      "Research-only Antardasha date arithmetic; no customer-facing prediction is enabled.",
      "Requires the full theoretical Mahadasha start and end; a birth-clipped balance is insufficient.",
      `Uses ${yearLengthDays} days per year and proportional 120-year Vimshottari fractions.`,
      "No Pratyantardasha or lower sub-periods, interpretation, or remedial rules are implemented.",
      "Traditional calendar and regional conventions require independent validation.",
    ],
  };
}
