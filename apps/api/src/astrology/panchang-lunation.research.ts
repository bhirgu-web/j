import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLinearizedLahiriAyanamsha } from "./kundli-calculation";

export const PANCHANG_LUNATION_ALGORITHM = "geocentric-new-moon-and-sidereal-solar-ingress-research-v1";
export const PANCHANG_LUNATION_RELEASE_STATUS = "research_only" as const;
const HOUR = 60 * 60 * 1000;
const SCAN_STEP = 6 * HOUR;
const SEARCH_RADIUS = 40 * 24 * HOUR;

export interface LunationBoundary {
  utcInstant: string;
  localDateTime: string;
}
export interface SolarIngressBoundary extends LunationBoundary {
  fromSign: number;
  toSign: number;
}
export interface PanchangLunationResearchResult {
  algorithm: typeof PANCHANG_LUNATION_ALGORITHM;
  releaseStatus: typeof PANCHANG_LUNATION_RELEASE_STATUS;
  timeZone: string;
  referenceUtc: string;
  previousNewMoon: LunationBoundary;
  nextNewMoon: LunationBoundary;
  fullMoon: LunationBoundary;
  fullMoonSolarSignIndex: number;
  durationHours: number;
  solarIngresses: SolarIngressBoundary[];
  intercalationStatus: "adhika_candidate" | "regular_candidate" | "kshaya_candidate";
  monthNaming: "not_assigned";
  limitations: string[];
}

function normalize(value: number): number { return ((value % 360) + 360) % 360; }
function signed(value: number): number { return ((normalize(value) + 540) % 360) - 180; }
function elongationAt(instant: Date): number {
  const sun = calculateGeocentricTropicalLongitude("sun", instant);
  const moon = calculateGeocentricTropicalLongitude("moon", instant);
  return normalize(moon.longitudeDegrees - sun.longitudeDegrees);
}
function siderealSunAt(instant: Date): number {
  return normalize(calculateGeocentricTropicalLongitude("sun", instant).longitudeDegrees - calculateLinearizedLahiriAyanamsha(instant));
}
function formatLocal(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone, calendar: "gregory", numberingSystem: "latn", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23", timeZoneName: "shortOffset",
  }).formatToParts(instant);
  const v = Object.fromEntries(parts.filter(x => x.type !== "literal").map(x => [x.type, x.value]));
  return `${v.year}-${v.month}-${v.day} ${v.hour}:${v.minute}:${v.second} ${v.timeZoneName}`;
}
function refineNewMoon(leftInput: Date, rightInput: Date): Date {
  let left = new Date(leftInput), right = new Date(rightInput);
  let leftValue = signed(elongationAt(left)), rightValue = signed(elongationAt(right));
  if (!(leftValue <= 0 && rightValue >= 0)) throw new RangeError("New-moon root is not bracketed.");
  while (right.getTime() - left.getTime() > 1000) {
    const middle = new Date(Math.floor((left.getTime() + right.getTime()) / 2));
    const value = signed(elongationAt(middle));
    if (value >= 0) { right = middle; rightValue = value; }
    else { left = middle; leftValue = value; }
  }
  void leftValue; void rightValue;
  return new Date(Math.round((left.getTime() + right.getTime()) / 2));
}
function findFullMoon(start: Date, end: Date): Date {
  let left = new Date(start);
  let leftValue = signed(elongationAt(left) - 180);
  for (let time = start.getTime() + SCAN_STEP; time <= end.getTime(); time += SCAN_STEP) {
    const right = new Date(Math.min(time, end.getTime()));
    const rightValue = signed(elongationAt(right) - 180);
    if (leftValue <= 0 && rightValue >= 0 && rightValue - leftValue < 10) {
      let low = left;
      let high = right;
      while (high.getTime() - low.getTime() > 1000) {
        const middle = new Date(Math.floor((low.getTime() + high.getTime()) / 2));
        if (signed(elongationAt(middle) - 180) >= 0) high = middle;
        else low = middle;
      }
      return new Date(Math.round((low.getTime() + high.getTime()) / 2));
    }
    left = right;
    leftValue = rightValue;
  }
  throw new RangeError("Could not locate the full moon inside the supplied lunation.");
}
function findNewMoons(anchor: Date): [Date, Date] {
  const start = anchor.getTime() - SEARCH_RADIUS;
  const end = anchor.getTime() + SEARCH_RADIUS;
  let previous: Date | null = null;
  let next: Date | null = null;
  let left = new Date(start);
  let leftValue = signed(elongationAt(left));
  for (let time = start + SCAN_STEP; time <= end; time += SCAN_STEP) {
    const right = new Date(Math.min(time, end));
    const rightValue = signed(elongationAt(right));
    if (leftValue <= 0 && rightValue >= 0 && rightValue - leftValue < 10) {
      const root = refineNewMoon(left, right);
      if (root.getTime() <= anchor.getTime()) previous = root;
      if (root.getTime() > anchor.getTime() && !next) next = root;
    }
    left = right;
    leftValue = rightValue;
  }
  if (!previous || !next) throw new RangeError("Could not find adjacent new moons within the 40-day search window.");
  return [previous, next];
}
function refineIngress(leftInput: Date, rightInput: Date, fromSign: number): Date {
  let left = new Date(leftInput), right = new Date(rightInput);
  const leftLongitude = siderealSunAt(left);
  const boundary = normalize((fromSign % 12) * 30);
  const targetOffset = signed(boundary - leftLongitude);
  while (right.getTime() - left.getTime() > 1000) {
    const middle = new Date(Math.floor((left.getTime() + right.getTime()) / 2));
    const offset = signed(siderealSunAt(middle) - leftLongitude);
    if (offset >= targetOffset) right = middle;
    else left = middle;
  }
  return new Date(Math.round((left.getTime() + right.getTime()) / 2));
}
function findSolarIngresses(start: Date, end: Date, timeZone: string): SolarIngressBoundary[] {
  const results: SolarIngressBoundary[] = [];
  let left = new Date(start);
  let leftSign = Math.floor(siderealSunAt(left) / 30) + 1;
  for (let time = start.getTime() + SCAN_STEP; time <= end.getTime(); time += SCAN_STEP) {
    const right = new Date(Math.min(time, end.getTime()));
    const rightSign = Math.floor(siderealSunAt(right) / 30) + 1;
    if (rightSign !== leftSign) {
      const crossed = (rightSign - leftSign + 12) % 12;
      if (crossed !== 1) throw new RangeError("Solar ingress scan skipped a sign boundary.");
      const instant = refineIngress(left, right, leftSign);
      results.push({
        utcInstant: instant.toISOString(),
        localDateTime: formatLocal(instant, timeZone),
        fromSign: leftSign,
        toSign: rightSign,
      });
    }
    left = right;
    leftSign = rightSign;
  }
  return results;
}

/**
 * Finds the conjunction-bounded lunation and solar ingresses inside it.
 * This intentionally does not assign a named lunar month or regional month
 * convention; no customer-facing use until ephemeris/source review.
 */
export function calculatePanchangLunationResearch(
  instant: Date,
  timeZone: string,
): PanchangLunationResearchResult {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError("A valid UTC instant is required for lunation calculation.");
  }
  if (typeof timeZone !== "string" || !timeZone.trim()) throw new TypeError("An IANA timezone is required.");
  new Intl.DateTimeFormat("en", { timeZone }).format(instant);
  const [previous, next] = findNewMoons(instant);
  const fullMoon = findFullMoon(previous, next);
  const fullMoonSolarSignIndex = Math.floor(siderealSunAt(fullMoon) / 30);
  const solarIngresses = findSolarIngresses(previous, next, timeZone);
  const durationHours = (next.getTime() - previous.getTime()) / HOUR;
  if (durationHours < 600 || durationHours > 800) throw new RangeError("Lunation duration is outside the expected 25-33 day range.");
  return {
    algorithm: PANCHANG_LUNATION_ALGORITHM,
    releaseStatus: PANCHANG_LUNATION_RELEASE_STATUS,
    timeZone,
    referenceUtc: instant.toISOString(),
    previousNewMoon: { utcInstant: previous.toISOString(), localDateTime: formatLocal(previous, timeZone) },
    nextNewMoon: { utcInstant: next.toISOString(), localDateTime: formatLocal(next, timeZone) },
    fullMoon: { utcInstant: fullMoon.toISOString(), localDateTime: formatLocal(fullMoon, timeZone) },
    fullMoonSolarSignIndex,
    durationHours,
    solarIngresses,
    intercalationStatus: solarIngresses.length === 0 ? "adhika_candidate" : solarIngresses.length > 1 ? "kshaya_candidate" : "regular_candidate",
    monthNaming: "not_assigned",
    limitations: [
      "Research-only conjunction and sidereal solar-ingress model using Astronomy Engine and a preliminary linearized Lahiri ayanamsha.",
      "Full-moon instant and its sidereal solar sign are estimated for downstream convention-driven month naming; the named month is not assigned here.",
      "Amanta/Purnimanta regional month starts, Adhika Maas naming and Kshaya Maas interpretation are not assigned.",
      "Requires independent ephemeris fixtures, authoritative calendar comparison and practitioner review; not enabled for customer-facing Panchang.",
    ],
  };
}
