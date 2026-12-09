/**
 * Research-only Vimshottari Mahadasha timeline primitive.
 *
 * Uses the standard 120-year nine-lord sequence and the Moon's sidereal
 * longitude within its birth Nakshatra. Calendar duration is modeled as
 * 365.25 days per dasha year; regional/traditional year conventions and
 * antardasha interpretation require separate validation.
 */
export const VIMSHOTTARI_DASHA_ALGORITHM = "vimshottari-mahadasha-120y-365.25d-v1";
export const VIMSHOTTARI_DASHA_RELEASE_STATUS = "research_only" as const;
const NAKSHATRA_SPAN_DEGREES = 360 / 27;
const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_DAYS = 365.25;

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
  startUtc: string;
  endUtc: string;
  durationDays: number;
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
  limitations: string[];
}

/** Builds the first nine consecutive Mahadasha periods from birth. */
export function calculateVimshottariMahadashaPreview(input: {
  birthUtc: string;
  siderealMoonLongitudeDegrees: number;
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

  const longitude = ((input.siderealMoonLongitudeDegrees % 360) + 360) % 360;
  const nakshatraIndex = Math.min(26, Math.floor((longitude + 1e-12) / NAKSHATRA_SPAN_DEGREES));
  const positionInNakshatra = longitude - nakshatraIndex * NAKSHATRA_SPAN_DEGREES;
  const nakshatraProgress = positionInNakshatra / NAKSHATRA_SPAN_DEGREES;
  const startingLordIndex = nakshatraIndex % DASHA_LORDS.length;
  const startingLord = DASHA_LORDS[startingLordIndex];
  const balanceAtBirthDays = startingLord.years * (1 - nakshatraProgress) * YEAR_DAYS;

  let cursor = birth.getTime();
  const periods: VimshottariMahadashaPeriod[] = [];
  for (let offset = 0; offset < DASHA_LORDS.length; offset++) {
    const item = DASHA_LORDS[(startingLordIndex + offset) % DASHA_LORDS.length];
    const durationDays = offset === 0 ? balanceAtBirthDays : item.years * YEAR_DAYS;
    const end = cursor + durationDays * DAY_MS / 1;
    periods.push({
      lord: item.lord,
      fullYears: item.years,
      balanceAtBirthDays: offset === 0 ? balanceAtBirthDays : null,
      startUtc: new Date(cursor).toISOString(),
      endUtc: new Date(end).toISOString(),
      durationDays,
    });
    cursor = end;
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
    limitations: [
      "Research-only Mahadasha timeline; not enabled for customer-facing predictions.",
      "Uses 365.25 days per Vimshottari year; traditional calendar-year and ayanamsa conventions may differ.",
      "Only the first nine Mahadasha periods are returned; Antardasha and lower sub-periods are not implemented.",
      "Input Moon longitude must come from a separately validated sidereal ephemeris and ayanamsa.",
      "No interpretive predictions, remedial recommendations or tradition-specific rules are applied.",
    ],
  };
}
