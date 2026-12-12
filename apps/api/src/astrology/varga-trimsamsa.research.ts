/**
 * Research-only Parashara D30 Trimsamsa mapping.
 * Odd-sign intervals: 0-5 Mars/Aries, 5-10 Saturn/Aquarius,
 * 10-18 Jupiter/Sagittarius, 18-25 Mercury/Gemini, 25-30 Venus/Libra.
 * Even-sign intervals: 0-5 Venus/Taurus, 5-12 Mercury/Virgo,
 * 12-20 Jupiter/Pisces, 20-25 Saturn/Capricorn, 25-30 Mars/Scorpio.
 * Interval boundaries are half-open. Source edition/reviewer approval pending.
 */
export const TRIMSAMSA_ALGORITHM = "parashari-d30-odd-even-unequal-five-lord-segments-v1";
export const TRIMSAMSA_RELEASE_STATUS = "research_only" as const;

type TrimsamsaLord = "Mars" | "Saturn" | "Jupiter" | "Mercury" | "Venus";
interface SegmentRule { upper: number; lord: TrimsamsaLord; sign: number }

const ODD_RULES: readonly SegmentRule[] = [
  { upper: 5, lord: "Mars", sign: 1 },
  { upper: 10, lord: "Saturn", sign: 11 },
  { upper: 18, lord: "Jupiter", sign: 9 },
  { upper: 25, lord: "Mercury", sign: 3 },
  { upper: 30, lord: "Venus", sign: 7 },
];
const EVEN_RULES: readonly SegmentRule[] = [
  { upper: 5, lord: "Venus", sign: 2 },
  { upper: 12, lord: "Mercury", sign: 6 },
  { upper: 20, lord: "Jupiter", sign: 12 },
  { upper: 25, lord: "Saturn", sign: 10 },
  { upper: 30, lord: "Mars", sign: 8 },
];

export interface TrimsamsaResearchResult {
  algorithm: typeof TRIMSAMSA_ALGORITHM;
  releaseStatus: typeof TRIMSAMSA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: number;
  trimsamsaSign: number;
  trimsamsaDegree: number;
  lord: TrimsamsaLord;
  segmentStart: number;
  segmentEnd: number;
  convention: "odd-sign-five-unequal-segments" | "even-sign-five-unequal-segments";
}

export function calculateTrimsamsaResearch(rashiSign: number, rashiDegree: number): TrimsamsaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const rules = rashiSign % 2 === 1 ? ODD_RULES : EVEN_RULES;
  const index = rules.findIndex(rule => rashiDegree < rule.upper);
  const segmentIndex = index < 0 ? rules.length - 1 : index;
  const rule = rules[segmentIndex];
  const segmentStart = segmentIndex === 0 ? 0 : rules[segmentIndex - 1].upper;
  const segmentEnd = rule.upper;
  return {
    algorithm: TRIMSAMSA_ALGORITHM,
    releaseStatus: TRIMSAMSA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: segmentIndex + 1,
    trimsamsaSign: rule.sign,
    trimsamsaDegree: ((rashiDegree - segmentStart) / (segmentEnd - segmentStart)) * 30,
    lord: rule.lord,
    segmentStart,
    segmentEnd,
    convention: rashiSign % 2 === 1 ? "odd-sign-five-unequal-segments" : "even-sign-five-unequal-segments",
  };
}
