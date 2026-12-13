import { calculateTithiBoundaries } from "./panchang-tithi-boundaries";
import { calculateKaranaBoundaries } from "./panchang-karana-boundaries";
import { calculateYogaBoundaries } from "./panchang-yoga-boundaries";
import { calculateNakshatraBoundaries } from "./panchang-nakshatra-boundaries";

export const PANCHANG_DAY_TRANSITION_ENUMERATOR_ALGORITHM =
  "local-civil-day-transition-enumerator-research-v1";
export const PANCHANG_DAY_TRANSITION_ENUMERATOR_RELEASE_STATUS = "research_only" as const;

export type PanchangTransitionLimb = "tithi" | "karana" | "yoga" | "nakshatra";

export interface PanchangDayTransition {
  limb: PanchangTransitionLimb;
  utcInstant: string;
  localDateTime: string;
  boundaryDegrees: number;
}

export interface PanchangDayTransitionEnumeratorInput {
  /** UTC instant corresponding to local civil midnight, resolved by caller. */
  startUtc: string;
  /** UTC instant corresponding to the next local civil midnight, resolved by caller. */
  endUtc: string;
  timeZone: string;
}

/**
 * Enumerates transitions inside a caller-resolved local civil-day UTC interval.
 * The caller must resolve both local midnights with the IANA timezone database;
 * this module deliberately does not assume a 24-hour day (DST can change it).
 */
export function enumeratePanchangDayTransitionsResearch(
  input: PanchangDayTransitionEnumeratorInput,
) {
  if (!input || typeof input !== "object") throw new TypeError("Transition enumeration input is required.");
  const start = new Date(input.startUtc);
  const end = new Date(input.endUtc);
  if (!Number.isFinite(start.getTime()) || start.toISOString() !== input.startUtc) {
    throw new TypeError("startUtc must be a canonical ISO UTC timestamp.");
  }
  if (!Number.isFinite(end.getTime()) || end.toISOString() !== input.endUtc || end <= start) {
    throw new RangeError("endUtc must be a later canonical ISO UTC timestamp.");
  }
  if (typeof input.timeZone !== "string" || !input.timeZone.trim() || input.timeZone.length > 128) {
    throw new TypeError("A bounded IANA timezone is required.");
  }
  new Intl.DateTimeFormat("en", { timeZone: input.timeZone }).format(start);

  const transitions: PanchangDayTransition[] = [];
  const specifications = [
    {
      limb: "tithi" as const,
      calculate: calculateTithiBoundaries,
      getEnd: (value: ReturnType<typeof calculateTithiBoundaries>) => ({
        utcInstant: value.tithiEnd.utcInstant,
        localDateTime: value.tithiEnd.localDateTime,
        boundaryDegrees: value.tithiEnd.boundaryElongationDegrees,
      }),
    },
    {
      limb: "karana" as const,
      calculate: calculateKaranaBoundaries,
      getEnd: (value: ReturnType<typeof calculateKaranaBoundaries>) => ({
        utcInstant: value.karanaEnd.utcInstant,
        localDateTime: value.karanaEnd.localDateTime,
        boundaryDegrees: value.karanaEnd.boundaryElongationDegrees,
      }),
    },
    {
      limb: "yoga" as const,
      calculate: calculateYogaBoundaries,
      getEnd: (value: ReturnType<typeof calculateYogaBoundaries>) => ({
        utcInstant: value.yogaEnd.utcInstant,
        localDateTime: value.yogaEnd.localDateTime,
        boundaryDegrees: value.yogaEnd.boundarySumDegrees,
      }),
    },
    {
      limb: "nakshatra" as const,
      calculate: calculateNakshatraBoundaries,
      getEnd: (value: ReturnType<typeof calculateNakshatraBoundaries>) => ({
        utcInstant: value.nakshatraEnd.utcInstant,
        localDateTime: value.nakshatraEnd.localDateTime,
        boundaryDegrees: value.nakshatraEnd.siderealLongitudeDegrees,
      }),
    },
  ];

  for (const specification of specifications) {
    let cursor = start.getTime();
    let iterations = 0;
    while (cursor < end.getTime()) {
      iterations += 1;
      if (iterations > 12) {
        throw new RangeError("Transition enumeration exceeded its per-limb safety limit.");
      }
      const anchor = new Date(Math.min(cursor + 1000, end.getTime()));
      const boundary = specification.getEnd(specification.calculate(anchor, input.timeZone));
      const boundaryMs = Date.parse(boundary.utcInstant);
      if (!Number.isFinite(boundaryMs) || boundaryMs <= cursor) {
        throw new RangeError("A calculated transition did not advance the UTC cursor.");
      }
      if (boundaryMs > end.getTime()) break;
      transitions.push({ limb: specification.limb, ...boundary });
      cursor = boundaryMs + 1000;
    }
  }

  transitions.sort((a, b) => Date.parse(a.utcInstant) - Date.parse(b.utcInstant) ||
    a.limb.localeCompare(b.limb));

  return {
    algorithm: PANCHANG_DAY_TRANSITION_ENUMERATOR_ALGORITHM,
    releaseStatus: PANCHANG_DAY_TRANSITION_ENUMERATOR_RELEASE_STATUS,
    startUtc: input.startUtc,
    endUtc: input.endUtc,
    timeZone: input.timeZone,
    transitions,
    limitations: [
      "Research-only transition enumeration; caller must resolve true local civil midnight instants using the IANA timezone database.",
      "The selected ephemeris, ayanamsha and limb boundary algorithms remain research-only and require independent source/fixture review.",
      "This enumerates Tithi, Karana, Yoga and Nakshatra transitions only; it does not decide festivals, vrat, muhurta or observance dates.",
      "No 24-hour assumption is made; startUtc and endUtc may span 23, 24 or 25 hours.",
    ],
  };
}
