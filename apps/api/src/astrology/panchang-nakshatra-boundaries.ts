import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLinearizedLahiriAyanamsha } from "./kundli-calculation";
import { classifyNakshatraPada } from "./panchang-classifiers";

export const NAKSHATRA_BOUNDARY_ALGORITHM = "sidereal-moon-27-segment-bisection-v1";
const SEGMENT_DEGREES = 360 / 27;

export interface NakshatraBoundary {
  utcInstant: string;
  localDateTime: string;
  siderealLongitudeDegrees: number;
}

export interface NakshatraBoundaryResult {
  algorithm: typeof NAKSHATRA_BOUNDARY_ALGORITHM;
  nakshatraStart: NakshatraBoundary;
  nakshatraEnd: NakshatraBoundary;
  durationMinutes: number;
}

function normalize(value: number): number {
  return ((value % 360) + 360) % 360;
}

function signedDifference(to: number, from: number): number {
  return ((normalize(to) - normalize(from) + 540) % 360) - 180;
}

function siderealMoonAt(instant: Date): number {
  const moon = calculateGeocentricTropicalLongitude("moon", instant);
  return normalize(moon.longitudeDegrees - calculateLinearizedLahiriAyanamsha(instant));
}

function formatLocal(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone, calendar: "gregory", numberingSystem: "latn",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23", timeZoneName: "shortOffset",
  }).formatToParts(instant);
  const values = Object.fromEntries(parts.filter((p) => p.type !== "literal").map((p) => [p.type, p.value]));
  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second} ${values.timeZoneName}`;
}

function findBoundary(anchor: Date, anchorLongitude: number, targetOffset: number, direction: -1 | 1): Date {
  const valueAt = (instant: Date) => signedDifference(siderealMoonAt(instant), anchorLongitude) - targetOffset;
  const initial = valueAt(anchor);
  if (Math.abs(initial) < 1e-10) return new Date(anchor);
  const stepMs = 3 * 60 * 60 * 1000;
  let near = new Date(anchor);
  let nearValue = initial;
  let far: Date | null = null;
  let farValue = 0;
  for (let i = 1; i <= 16; i++) {
    far = new Date(anchor.getTime() + direction * i * stepMs);
    farValue = valueAt(far);
    if ((direction < 0 && farValue <= 0) || (direction > 0 && farValue >= 0)) break;
    near = far;
    nearValue = farValue;
    far = null;
  }
  if (!far) throw new RangeError("Could not bracket adjacent nakshatra boundary within 48 hours.");
  let left = direction < 0 ? far : near;
  let right = direction < 0 ? near : far;
  let leftValue = direction < 0 ? farValue : nearValue;
  while (right.getTime() - left.getTime() > 1000) {
    const middle = new Date(Math.floor((left.getTime() + right.getTime()) / 2));
    const middleValue = valueAt(middle);
    if ((leftValue <= 0 && middleValue <= 0) || (leftValue >= 0 && middleValue >= 0)) {
      left = middle;
      leftValue = middleValue;
    } else right = middle;
  }
  return new Date(Math.round((left.getTime() + right.getTime()) / 2));
}

/** Finds adjacent sidereal Moon nakshatra boundaries; root-finding is in UTC. */
export function calculateNakshatraBoundaries(instant: Date, timeZone: string): NakshatraBoundaryResult {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError("A valid UTC instant is required for nakshatra boundaries.");
  }
  if (typeof timeZone !== "string" || !timeZone.trim()) {
    throw new TypeError("An IANA timezone is required for nakshatra boundary display.");
  }
  new Intl.DateTimeFormat("en", { timeZone }).format(instant);
  const anchorLongitude = siderealMoonAt(instant);
  const nakshatra = classifyNakshatraPada(
    calculateGeocentricTropicalLongitude("moon", instant).longitudeDegrees,
    instant,
  );
  const startLongitude = (nakshatra.ordinal - 1) * SEGMENT_DEGREES;
  const endLongitude = normalize(startLongitude + SEGMENT_DEGREES);
  const startOffset = signedDifference(startLongitude, anchorLongitude);
  const endOffset = signedDifference(endLongitude, anchorLongitude);
  const start = findBoundary(instant, anchorLongitude, startOffset, -1);
  const end = findBoundary(instant, anchorLongitude, endOffset, 1);
  const durationMinutes = (end.getTime() - start.getTime()) / 60000;
  if (!(durationMinutes > 0 && durationMinutes < 48 * 60)) {
    throw new RangeError("Calculated nakshatra duration is outside the supported 0-48 hour range.");
  }
  return {
    algorithm: NAKSHATRA_BOUNDARY_ALGORITHM,
    nakshatraStart: { utcInstant: start.toISOString(), localDateTime: formatLocal(start, timeZone), siderealLongitudeDegrees: normalize(startLongitude) },
    nakshatraEnd: { utcInstant: end.toISOString(), localDateTime: formatLocal(end, timeZone), siderealLongitudeDegrees: endLongitude },
    durationMinutes,
  };
}
