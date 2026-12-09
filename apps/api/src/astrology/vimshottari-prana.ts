/**
 * Research-only Vimshottari Prana Dasha subdivision.
 *
 * Produces the nine Prana sub-periods within one complete Sookshma interval.
 * It intentionally does not expand every Sookshma interval into 59,049+
 * records for a whole Mahadasha; callers can request a focused interval.
 */
import type { VimshottariLord } from "./vimshottari-antardasha";
import { resolveVimshottariYearLengthDays } from "./vimshottari-conventions";

export const VIMSHOTTARI_PRANA_ALGORITHM =
  "vimshottari-prana-proportional-120y-v1";
export const VIMSHOTTARI_PRANA_RELEASE_STATUS = "research_only" as const;

const DAY_MS = 86_400_000;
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

export interface VimshottariPranaInput {
  mahadashaLord: VimshottariLord;
  antardashaLord: VimshottariLord;
  pratyantardashaLord: VimshottariLord;
  sookshmaLord: VimshottariLord;
  sookshmaStartUtc: string;
  sookshmaEndUtc: string;
  clipStartUtc?: string;
  clipEndUtc?: string;
  yearLengthDays?: number;
}

export interface VimshottariPranaPeriod {
  mahadashaLord: VimshottariLord;
  antardashaLord: VimshottariLord;
  pratyantardashaLord: VimshottariLord;
  sookshmaLord: VimshottariLord;
  pranaLord: VimshottariLord;
  /** Visible interval after optional clipping. */
  startUtc: string;
  endUtc: string;
  /** Complete interval before clipping, for parent-child boundary audits. */
  theoreticalStartUtc: string;
  theoreticalEndUtc: string;
  fullDurationDays: number;
  visibleDurationDays: number;
  yearLengthDays: number;
}

function parseUtc(value: string, field: string): number {
  if (typeof value !== "string") {
    throw new TypeError(field + " must be an ISO-8601 UTC timestamp.");
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) {
    throw new TypeError(field + " must be a valid ISO-8601 timestamp ending in Z.");
  }
  return date.getTime();
}

/** Splits one full Sookshma interval into nine proportional Prana periods. */
export function calculateVimshottariPranaPreview(
  input: VimshottariPranaInput,
): {
  releaseStatus: typeof VIMSHOTTARI_PRANA_RELEASE_STATUS;
  algorithm: typeof VIMSHOTTARI_PRANA_ALGORITHM;
  yearLengthDays: number;
  periods: VimshottariPranaPeriod[];
  limitations: string[];
} {
  if (!input) throw new TypeError("A complete Sookshma interval is required.");
  const yearLengthDays = resolveVimshottariYearLengthDays(input.yearLengthDays);
  const sStart = parseUtc(input.sookshmaStartUtc, "Sookshma start");
  const sEnd = parseUtc(input.sookshmaEndUtc, "Sookshma end");
  if (sEnd <= sStart) throw new RangeError("Sookshma end must be after its start.");

  const sookshmaIndex = LORDS.findIndex((item) => item.lord === input.sookshmaLord);
  if (sookshmaIndex < 0) throw new TypeError("Unknown Sookshma lord.");
  for (const [key, value] of [
    ["Mahadasha lord", input.mahadashaLord],
    ["Antardasha lord", input.antardashaLord],
    ["Pratyantardasha lord", input.pratyantardashaLord],
  ] as const) {
    if (!LORDS.some((item) => item.lord === value)) {
      throw new TypeError("Unknown " + key + ".");
    }
  }

  const clipStart = input.clipStartUtc
    ? parseUtc(input.clipStartUtc, "Clip start")
    : sStart;
  const clipEnd = input.clipEndUtc
    ? parseUtc(input.clipEndUtc, "Clip end")
    : sEnd;
  if (clipEnd <= clipStart) throw new RangeError("Clip end must be after clip start.");

  const sookshmaDays = (sEnd - sStart) / DAY_MS;
  const periods: VimshottariPranaPeriod[] = [];
  let cursor = sStart;
  for (let offset = 0; offset < LORDS.length; offset++) {
    const prana = LORDS[(sookshmaIndex + offset) % LORDS.length];
    const fullDurationDays = sookshmaDays * prana.years / 120;
    const next = offset === LORDS.length - 1
      ? sEnd
      : cursor + fullDurationDays * DAY_MS;
    const visibleStart = Math.max(cursor, clipStart);
    const visibleEnd = Math.min(next, clipEnd);
    if (visibleEnd > visibleStart) {
      periods.push({
        mahadashaLord: input.mahadashaLord,
        antardashaLord: input.antardashaLord,
        pratyantardashaLord: input.pratyantardashaLord,
        sookshmaLord: input.sookshmaLord,
        pranaLord: prana.lord,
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
    releaseStatus: VIMSHOTTARI_PRANA_RELEASE_STATUS,
    algorithm: VIMSHOTTARI_PRANA_ALGORITHM,
    periods,
    yearLengthDays,
    limitations: [
      "Research-only Prana subdivision; not exposed through customer APIs or UI.",
      "Uses proportional 120-year Vimshottari lord fractions within the supplied Sookshma interval.",
      "Requires a complete theoretical Sookshma interval; clipped output is applied only after boundaries are generated.",
      "The proportional duration rule is cross-checked against BPHS Chapter 63, verse 1; year-length, timestamp rounding and lineage-specific conventions still require expert validation.",
    ],
  };
}

/** Convenience adapter for a Sookshma record produced by the timeline engine. */
export function calculateVimshottariPranaForSookshma(
  period: {
    mahadashaLord: VimshottariLord;
    antardashaLord: VimshottariLord;
    pratyantardashaLord: VimshottariLord;
    sookshmaLord: VimshottariLord;
    /** Visible interval; retained for context, never used as Prana's parent span. */
    startUtc: string;
    endUtc: string;
    /** Complete un-clipped Sookshma interval from the timeline generator. */
    theoreticalStartUtc: string;
    theoreticalEndUtc: string;
    yearLengthDays?: number;
  },
  clipping?: { clipStartUtc?: string; clipEndUtc?: string },
) {
  if (!period) throw new TypeError("A Sookshma period from the timeline is required.");
  return calculateVimshottariPranaPreview({
    mahadashaLord: period.mahadashaLord,
    antardashaLord: period.antardashaLord,
    pratyantardashaLord: period.pratyantardashaLord,
    sookshmaLord: period.sookshmaLord,
    sookshmaStartUtc: period.theoreticalStartUtc,
    sookshmaEndUtc: period.theoreticalEndUtc,
    yearLengthDays: period.yearLengthDays,
    ...(clipping ?? {
      clipStartUtc: period.startUtc,
      clipEndUtc: period.endUtc,
    }),
  });
}
