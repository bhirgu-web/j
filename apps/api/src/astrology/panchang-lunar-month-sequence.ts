export interface LunarMonthSequenceBoundary {
  /** Exact geocentric new-moon instant, canonical UTC. */
  utcInstant: string;
  /** Sidereal solar rashi occupied at this boundary (Mesha=0 ... Meena=11). */
  solarRashiIndex: number;
}

export interface LunarMonthSequenceIngress {
  /** Exact sidereal solar-ingress instant, canonical UTC. */
  utcInstant: string;
  /** Rashi entered at this instant (Mesha=0 ... Meena=11). */
  rashiIndex: number;
}

export interface LunarMonthSequenceInput {
  /** At least two consecutive new-moon boundaries, in chronological order. */
  newMoons: LunarMonthSequenceBoundary[];
  /** Complete ordered ingress stream spanning the supplied boundary range. */
  solarIngresses: LunarMonthSequenceIngress[];
}

export interface LunarMonthSequenceInterval {
  startUtc: string;
  endUtc: string;
  solarRashiAtStart: number;
  solarIngressCount: number;
  ingressRashiIndices: number[];
  kind: "regular" | "adhika" | "kshaya_candidate";
}

/**
 * Validates a bounded new-moon/solar-ingress sequence and classifies each
 * half-open lunation by ingress count. It intentionally does not assign
 * regional month names or the skipped name in a Kshaya episode.
 */
export function validateLunarMonthSequence(
  input: LunarMonthSequenceInput,
): LunarMonthSequenceInterval[] {
  if (!input || !Array.isArray(input.newMoons) || input.newMoons.length < 2) {
    throw new TypeError("At least two ordered new-moon boundaries are required.");
  }
  if (!Array.isArray(input.solarIngresses)) {
    throw new TypeError("solarIngresses must be an array.");
  }

  const parse = (value: string, field: string): number => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) {
      throw new TypeError(field + " must be a canonical UTC ISO timestamp ending in Z.");
    }
    const parts = value.match(/^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2}):(\\d{2})(?:\\.(\\d{1,3}))?Z$/);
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
  };

  const boundaries = input.newMoons.map((event, index) => {
    if (!event || !Number.isInteger(event.solarRashiIndex) || event.solarRashiIndex < 0 || event.solarRashiIndex > 11) {
      throw new TypeError("newMoons[" + index + "].solarRashiIndex must be from 0 through 11.");
    }
    return {
      ms: parse(event.utcInstant, "newMoons[" + index + "].utcInstant"),
      utcInstant: new Date(parse(event.utcInstant, "newMoons[" + index + "].utcInstant")).toISOString(),
      solarRashiIndex: event.solarRashiIndex,
    };
  });

  for (let i = 1; i < boundaries.length; i++) {
    const span = boundaries[i].ms - boundaries[i - 1].ms;
    if (span < 20 * 86_400_000 || span > 35 * 86_400_000) {
      throw new RangeError("Consecutive new-moon boundaries must span between 20 and 35 days.");
    }
  }

  const first = boundaries[0].ms;
  const last = boundaries[boundaries.length - 1].ms;
  const ingresses = input.solarIngresses.map((event, index) => {
    if (!event || !Number.isInteger(event.rashiIndex) || event.rashiIndex < 0 || event.rashiIndex > 11) {
      throw new TypeError("solarIngresses[" + index + "].rashiIndex must be from 0 through 11.");
    }
    return {
      ms: parse(event.utcInstant, "solarIngresses[" + index + "].utcInstant"),
      utcInstant: new Date(parse(event.utcInstant, "solarIngresses[" + index + "].utcInstant")).toISOString(),
      rashiIndex: event.rashiIndex,
    };
  });

  if (ingresses.length > 0) {
    const expectedFirstRashi = ingresses[0].ms === first
      ? boundaries[0].solarRashiIndex
      : (boundaries[0].solarRashiIndex + 1) % 12;
    if (ingresses[0].rashiIndex !== expectedFirstRashi) {
      throw new RangeError("The first ingress must follow the initial new-moon solar rashi.");
    }
  }

  for (let i = 0; i < ingresses.length; i++) {
    if (ingresses[i].ms < first || ingresses[i].ms > last) {
      throw new RangeError("Every ingress must fall within the inclusive sequence boundary range.");
    }
    if (i > 0 && (
      ingresses[i].ms <= ingresses[i - 1].ms ||
      ingresses[i].rashiIndex !== (ingresses[i - 1].rashiIndex + 1) % 12
    )) {
      throw new RangeError("Solar ingresses must be strictly ordered and enter consecutive rashis.");
    }
  }

  const results: LunarMonthSequenceInterval[] = [];
  let ingressCursor = 0;
  let currentRashi = boundaries[0].solarRashiIndex;

  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i];
    const end = boundaries[i + 1];

    // An ingress exactly at this new-moon boundary belongs to the interval
    // starting here. Keep it in this interval's count and transition list.
    const intervalIngresses: typeof ingresses = [];
    while (ingressCursor < ingresses.length && ingresses[ingressCursor].ms === start.ms) {
      intervalIngresses.push(ingresses[ingressCursor]);
      currentRashi = ingresses[ingressCursor].rashiIndex;
      ingressCursor++;
    }
    if (currentRashi !== start.solarRashiIndex) {
      throw new RangeError("New-moon solar rashi does not match the ordered ingress sequence.");
    }

    while (ingressCursor < ingresses.length && ingresses[ingressCursor].ms < end.ms) {
      intervalIngresses.push(ingresses[ingressCursor]);
      currentRashi = ingresses[ingressCursor].rashiIndex;
      ingressCursor++;
    }

    results.push({
      startUtc: start.utcInstant,
      endUtc: end.utcInstant,
      solarRashiAtStart: start.solarRashiIndex,
      solarIngressCount: intervalIngresses.length,
      ingressRashiIndices: intervalIngresses.map((event) => event.rashiIndex),
      kind: intervalIngresses.length === 0
        ? "adhika"
        : intervalIngresses.length === 1
          ? "regular"
          : "kshaya_candidate",
    });
  }

  const finalBoundary = boundaries[boundaries.length - 1];
  while (ingressCursor < ingresses.length && ingresses[ingressCursor].ms <= finalBoundary.ms) {
    currentRashi = ingresses[ingressCursor].rashiIndex;
    ingressCursor++;
  }
  if (currentRashi !== finalBoundary.solarRashiIndex) {
    throw new RangeError("Final new-moon solar rashi does not match the ordered ingress sequence.");
  }

  return results;
}
