/**
 * Research-only Vimshottari Mahadasha timeline primitive.
 *
 * Uses the standard 120-year nine-lord sequence and the Moon's sidereal
 * longitude within its birth Nakshatra. Calendar duration uses an explicit
 * supported year-length convention (365.25-day default or 360-day alternative);
 * regional/traditional year conventions and interpretation require validation.
 */
export const VIMSHOTTARI_DASHA_ALGORITHM = "vimshottari-mahadasha-120y-configurable-year-v3";
export const VIMSHOTTARI_DASHA_RELEASE_STATUS = "research_only" as const;
const NAKSHATRA_SPAN_DEGREES = 360 / 27;
const DAY_MS = 24 * 60 * 60 * 1000;
import { resolveVimshottariYearLengthDays } from "./vimshottari-conventions";

const DASHA_LORDS = [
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

export interface VimshottariMahadashaPeriod {
  lord: (typeof DASHA_LORDS)[number]["lord"];
  fullYears: number;
  balanceAtBirthDays: number | null;
  /** Visible interval; the first period starts at birth. */
  startUtc: string;
  endUtc: string;
  durationDays: number;
  /** Full, un-clipped Mahadasha interval for nested Dasha calculations. */
  theoreticalStartUtc: string;
  theoreticalEndUtc: string;
  /** Portion of the first Mahadasha elapsed before birth; zero thereafter. */
  elapsedBeforeBirthDays: number;
}

export interface VimshottariMahadashaPreview {
  releaseStatus: typeof VIMSHOTTARI_DASHA_RELEASE_STATUS;
  algorithm: typeof VIMSHOTTARI_DASHA_ALGORITHM;
  birthUtc: string;
  siderealMoonLongitudeDegrees: number;
  nakshatraIndex: number;
  nakshatraProgress: number;
  startingLord: VimshottariMahadashaPeriod["lord"];
  balanceAtBirthDays: number;
  periods: VimshottariMahadashaPeriod[];
  yearLengthDays: number;
  limitations: string[];
}

/** Builds nine visible Mahadasha periods and retains full theoretical boundaries. */
export function calculateVimshottariMahadashaPreview(input: {
  birthUtc: string;
  siderealMoonLongitudeDegrees: number;
  yearLengthDays?: number;
}): VimshottariMahadashaPreview {
  if (!input || typeof input.birthUtc !== "string") {
    throw new TypeError("A birth instant in ISO-8601 UTC format is required.");
  }
  const birth = new Date(input.birthUtc);
  if (!Number.isFinite(birth.getTime()) || birth.toISOString() !== input.birthUtc) {
    throw new TypeError("Birth instant must be a valid ISO-8601 timestamp ending in Z.");
  }
  if (!Number.isFinite(input.siderealMoonLongitudeDegrees)) {
    throw new TypeError("Sidereal Moon longitude must be finite.");
  }

  const yearLengthDays = resolveVimshottariYearLengthDays(input.yearLengthDays);
  const longitude = ((input.siderealMoonLongitudeDegrees % 360) + 360) % 360;
  // Keep the Nakshatra decision identical to Kundli's 108-Pada classifier.
  // A separate degree-space epsilon here can select the next Dasha lord while
  // Kundli still reports the previous Nakshatra at floating-point boundaries.
  const padaSegmentIndex = Math.min(107, Math.floor((longitude * 108 + 1e-10) / 360));
  const nakshatraIndex = Math.floor(padaSegmentIndex / 4);
  const rawProgress = (longitude - nakshatraIndex * NAKSHATRA_SPAN_DEGREES) / NAKSHATRA_SPAN_DEGREES;
  // The classifier's tiny boundary guard can place a value infinitesimally
  // before the boundary into the next Nakshatra; treat that as its boundary.
  const nakshatraProgress = Math.max(0, Math.min(1, rawProgress));
  const startingLordIndex = nakshatraIndex % DASHA_LORDS.length;
  const startingLord = DASHA_LORDS[startingLordIndex];
  const firstFullDurationDays = startingLord.years * yearLengthDays;
  const elapsedBeforeBirthDays = firstFullDurationDays * nakshatraProgress;
  const balanceAtBirthDays = firstFullDurationDays - elapsedBeforeBirthDays;

  let visibleCursor = birth.getTime();
  let theoreticalCursor = birth.getTime() - elapsedBeforeBirthDays * DAY_MS;
  const periods: VimshottariMahadashaPeriod[] = [];
  for (let offset = 0; offset < DASHA_LORDS.length; offset++) {
    const item = DASHA_LORDS[(startingLordIndex + offset) % DASHA_LORDS.length];
    const fullDurationDays = item.years * yearLengthDays;
    const theoreticalStart = theoreticalCursor;
    const theoreticalEnd = theoreticalStart + fullDurationDays * DAY_MS;
    const visibleStart = offset === 0 ? birth.getTime() : visibleCursor;
    const visibleEnd = theoreticalEnd;
    const durationDays = (visibleEnd - visibleStart) / DAY_MS;

    periods.push({
      lord: item.lord,
      fullYears: item.years,
      balanceAtBirthDays: offset === 0 ? balanceAtBirthDays : null,
      startUtc: new Date(visibleStart).toISOString(),
      endUtc: new Date(visibleEnd).toISOString(),
      durationDays,
      theoreticalStartUtc: new Date(theoreticalStart).toISOString(),
      theoreticalEndUtc: new Date(theoreticalEnd).toISOString(),
      elapsedBeforeBirthDays: offset === 0 ? elapsedBeforeBirthDays : 0,
    });
    visibleCursor = theoreticalEnd;
    theoreticalCursor = theoreticalEnd;
  }

  return {
    releaseStatus: VIMSHOTTARI_DASHA_RELEASE_STATUS,
    algorithm: VIMSHOTTARI_DASHA_ALGORITHM,
    birthUtc: birth.toISOString(),
    siderealMoonLongitudeDegrees: longitude,
    nakshatraIndex: nakshatraIndex + 1,
    nakshatraProgress,
    startingLord: startingLord.lord,
    balanceAtBirthDays,
    periods,
    yearLengthDays,
    limitations: [
      "Research-only Mahadasha timeline; not enabled for customer-facing predictions.",
      `Uses ${yearLengthDays} days per Vimshottari year; this is an explicit software convention, not a claim that one year length is universally canonical.`,
      "Theoretical full-period boundaries are exposed to support nested Antardasha calculations; downstream integration still requires validation.",
      "Only the first nine Mahadasha periods are returned; no interpretive predictions or tradition-specific rules are applied.",
      "Input Moon longitude must come from a separately validated sidereal ephemeris and ayanamsa.",
    ],
  };
}
