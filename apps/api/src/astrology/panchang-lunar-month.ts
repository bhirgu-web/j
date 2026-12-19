export const PANCHANG_LUNAR_MONTH_ALGORITHM = "new-moon-solar-ingress-classifier-v2";

export type LunarMonthConvention = "amanta" | "purnimanta";
export type LunarMonthKind = "regular" | "adhika" | "kshaya";

export interface SolarIngressEvent {
  /** UTC instant at which the sidereal Sun enters the next rashi. */
  utcInstant: string;
  /** Zero-based sidereal rashi index entered: Mesha=0 ... Meena=11. */
  rashiIndex: number;
}

export interface LunarMonthClassificationInput {
  /** Consecutive geocentric new-moon instants; interval is [start, end). */
  newMoonStartUtc: string;
  nextNewMoonUtc: string;
  /** Sidereal solar rashi occupied at the new-moon instant (Mesha=0 ... Meena=11). */
  solarRashiAtNewMoon: number;
  /** Solar ingress events from an independently validated ephemeris layer. */
  solarIngresses: SolarIngressEvent[];
  /** Purnimanta boundaries are supplied explicitly; never inferred from civil dates. */
  purnimaStartUtc?: string;
  nextPurnimaUtc?: string;
}

export interface LunarMonthClassification {
  algorithm: typeof PANCHANG_LUNAR_MONTH_ALGORITHM;
  releaseStatus: "research_only";
  convention: LunarMonthConvention;
  kind: LunarMonthKind;
  newMoonStartUtc: string;
  nextNewMoonUtc: string;
  solarIngressCount: number;
  ingressRashiIndices: number[];
  /** Solar rashi at the initial new moon; basis for nominal Amanta month-name mapping. */
  monthNameRashiIndex: number;
  /** Present only when explicit consecutive full-moon boundaries were supplied. */
  purnimantaInterval: { startUtc: string; endUtc: string } | null;
  limitations: string[];
}

function parseUtc(value: string, field: string): number {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) {
    throw new TypeError(field + " must be a canonical UTC ISO timestamp ending in Z.");
  }
  const parts = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/);
  const ms = Date.parse(value);
  if (!parts || !Number.isFinite(ms)) {
    throw new TypeError(field + " must be a valid UTC instant.");
  }
  const parsed = new Date(ms);
  const expected = [
    Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]),
    Number(parts[4]), Number(parts[5]), Number(parts[6]),
    Number((parts[7] ?? "").padEnd(3, "0") || "0"),
  ];
  const actual = [
    parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate(),
    parsed.getUTCHours(), parsed.getUTCMinutes(), parsed.getUTCSeconds(),
    parsed.getUTCMilliseconds(),
  ];
  if (actual.some((part, index) => part !== expected[index])) {
    throw new TypeError(field + " must be a valid UTC instant.");
  }
  return ms;
}

/**
 * Classifies the Amanta lunation by its solar-ingress count.
 * Purnimanta presentation is mapped to the corresponding Amanta month;
 * its explicit full-moon interval is descriptive and does not independently
 * reclassify Adhika/Kshaya. Zero ingress => Adhika; one => regular; >1 => Kshaya.
 *
 * This is deliberately a narrow research primitive, not a complete
 * traditional month-naming or festival decision engine. In particular,
 * regional naming rules and the assignment of a Kshaya month's skipped
 * name require a separately reviewed convention profile.
 */
export function classifyLunarMonth(
  input: LunarMonthClassificationInput,
  convention: LunarMonthConvention,
): LunarMonthClassification {
  if (convention !== "amanta" && convention !== "purnimanta") {
    throw new TypeError("Lunar month convention must be amanta or purnimanta.");
  }
  const start = parseUtc(input.newMoonStartUtc, "newMoonStartUtc");
  const end = parseUtc(input.nextNewMoonUtc, "nextNewMoonUtc");
  if (end <= start || end - start > 35 * 86_400_000 || end - start < 20 * 86_400_000) {
    throw new RangeError("Consecutive new-moon instants must span between 20 and 35 days.");
  }
  if (!Number.isInteger(input.solarRashiAtNewMoon) || input.solarRashiAtNewMoon < 0 || input.solarRashiAtNewMoon > 11) {
    throw new TypeError("solarRashiAtNewMoon must be a sidereal rashi index from 0 through 11.");
  }
  if (!Array.isArray(input.solarIngresses)) {
    throw new TypeError("solarIngresses must be an array.");
  }

  // Preserve caller order so malformed or incomplete ephemeris streams are rejected,
  // rather than silently repaired by sorting.
  const ingresses = input.solarIngresses.map((event, index) => {
    if (!event || !Number.isInteger(event.rashiIndex) || event.rashiIndex < 0 || event.rashiIndex > 11) {
      throw new TypeError("Each solar ingress must have a rashiIndex from 0 through 11.");
    }
    return { ms: parseUtc(event.utcInstant, "solarIngresses[" + index + "].utcInstant"), rashiIndex: event.rashiIndex };
  });

  for (let i = 0; i < ingresses.length; i++) {
    if (ingresses[i].ms < start || ingresses[i].ms >= end) {
      throw new RangeError("Every solar ingress must fall inside the half-open new-moon interval.");
    }
    if (i === 0) {
      const expectedFirstRashi = ingresses[i].ms === start
        ? input.solarRashiAtNewMoon
        : (input.solarRashiAtNewMoon + 1) % 12;
      if (ingresses[i].rashiIndex !== expectedFirstRashi) {
        throw new RangeError("The first solar ingress must follow the initial new-moon solar rashi in zodiac order.");
      }
    } else if (ingresses[i].ms === ingresses[i - 1].ms || ingresses[i].rashiIndex !== (ingresses[i - 1].rashiIndex + 1) % 12) {
      throw new RangeError("Solar ingress events must be unique and enter consecutive rashis in zodiac order.");
    }
  }

  let purnimantaInterval: { startUtc: string; endUtc: string } | null = null;
  if (convention === "purnimanta") {
    if (!input.purnimaStartUtc || !input.nextPurnimaUtc) {
      throw new TypeError("Purnimanta requires explicit consecutive full-moon boundary instants.");
    }
    const pStart = parseUtc(input.purnimaStartUtc, "purnimaStartUtc");
    const pEnd = parseUtc(input.nextPurnimaUtc, "nextPurnimaUtc");
    if (pEnd <= pStart || pEnd - pStart > 35 * 86_400_000 || pEnd - pStart < 20 * 86_400_000) {
      throw new RangeError("Consecutive full-moon instants must span between 20 and 35 days.");
    }
    purnimantaInterval = {
      startUtc: new Date(pStart).toISOString(),
      endUtc: new Date(pEnd).toISOString(),
    };
  } else if (input.purnimaStartUtc !== undefined || input.nextPurnimaUtc !== undefined) {
    throw new TypeError("Full-moon boundaries are accepted only for the purnimanta convention.");
  }

  const count = ingresses.length;
  const kind: LunarMonthKind = count === 0 ? "adhika" : count === 1 ? "regular" : "kshaya";
  return {
    algorithm: PANCHANG_LUNAR_MONTH_ALGORITHM,
    releaseStatus: "research_only",
    convention,
    kind,
    newMoonStartUtc: new Date(start).toISOString(),
    nextNewMoonUtc: new Date(end).toISOString(),
    solarIngressCount: count,
    ingressRashiIndices: ingresses.map((event) => event.rashiIndex),
    // Month naming is anchored to the solar sign at the initial new moon,
    // not the sign entered later inside the lunation. Adhika/Nija pairs
    // can therefore share the same month-name sign.
    monthNameRashiIndex: input.solarRashiAtNewMoon,
    purnimantaInterval,
    limitations: [
      "The initial-new-moon solar rashi is exposed as a month-name mapping input; regional month labels and Kshaya skipped-name assignment are not implemented.",
      "Adhika/Kshaya classification depends on independently validated new-moon and sidereal solar-ingress instants supplied by the caller.",
      "No festival, vrata, muhurta or observance date is inferred by this classifier.",
      "Research-only primitive; not enabled for customer-facing Panchang.",
    ],
  };
}
