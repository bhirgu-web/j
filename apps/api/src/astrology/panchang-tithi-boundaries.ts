import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { classifyTithi } from "./kundli-calculation";

export const TITHI_BOUNDARY_ALGORITHM = "geocentric-elongation-bisection-v1";

export interface TithiBoundary {
  utcInstant: string;
  localDateTime: string;
  boundaryElongationDegrees: number;
}

export interface TithiBoundaryResult {
  algorithm: typeof TITHI_BOUNDARY_ALGORITHM;
  tithiStart: TithiBoundary;
  tithiEnd: TithiBoundary;
  durationMinutes: number;
}

function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
}

/** Returns the signed shortest angular displacement in [-180, 180). */
export function signedAngularDifference(to: number, from: number): number {
  return ((normalizeDegrees(to) - normalizeDegrees(from) + 540) % 360) - 180;
}

function elongationAt(instant: Date): number {
  const sun = calculateGeocentricTropicalLongitude("sun", instant);
  const moon = calculateGeocentricTropicalLongitude("moon", instant);
  return normalizeDegrees(moon.longitudeDegrees - sun.longitudeDegrees);
}

function formatLocalDateTime(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "shortOffset",
  }).formatToParts(instant);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second} ${values.timeZoneName}`;
}

/**
 * Finds one adjacent 12-degree elongation boundary around an instant.
 * Relative elongation is unwrapped against the anchor, avoiding 0/360 wrap
 * errors. A 3-hour scan brackets the crossing; bisection refines it to 1 sec.
 */
function findBoundary(
  anchor: Date,
  anchorElongation: number,
  targetOffset: number,
  direction: -1 | 1,
): Date {
  const valueAt = (instant: Date): number =>
    signedAngularDifference(elongationAt(instant), anchorElongation) - targetOffset;

  const atAnchor = valueAt(anchor);
  if (Math.abs(atAnchor) < 1e-10) return new Date(anchor);

  let near = new Date(anchor);
  let nearValue = atAnchor;
  const stepMs = 3 * 60 * 60 * 1000;
  const maxSteps = 16; // 48 hours; comfortably spans adjacent lunar tithi boundaries.

  let far: Date | null = null;
  let farValue = 0;
  for (let step = 1; step <= maxSteps; step++) {
    far = new Date(anchor.getTime() + direction * step * stepMs);
    farValue = valueAt(far);
    if ((direction < 0 && farValue <= 0) || (direction > 0 && farValue >= 0)) break;
    near = far;
    nearValue = farValue;
    far = null;
  }
  if (!far) throw new RangeError("Could not bracket adjacent tithi boundary within 48 hours.");

  let left = direction < 0 ? far : near;
  let right = direction < 0 ? near : far;
  let leftValue = direction < 0 ? farValue : nearValue;
  let rightValue = direction < 0 ? nearValue : farValue;

  while (right.getTime() - left.getTime() > 1000) {
    const middle = new Date(Math.floor((left.getTime() + right.getTime()) / 2));
    const middleValue = valueAt(middle);
    if ((leftValue <= 0 && middleValue <= 0) || (leftValue >= 0 && middleValue >= 0)) {
      left = middle;
      leftValue = middleValue;
    } else {
      right = middle;
      rightValue = middleValue;
    }
  }
  void rightValue;
  return new Date(Math.round((left.getTime() + right.getTime()) / 2));
}

/**
 * Calculates the previous and next tithi transitions around a reference instant.
 * The supplied timezone is used only for display; all root-finding is in UTC.
 */
export function calculateTithiBoundaries(
  instant: Date,
  timeZone: string,
): TithiBoundaryResult {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError("A valid UTC instant is required for tithi boundaries.");
  }
  if (typeof timeZone !== "string" || !timeZone.trim()) {
    throw new TypeError("An IANA timezone is required for tithi boundary display.");
  }
  // Validate timezone before performing ephemeris calculations.
  new Intl.DateTimeFormat("en", { timeZone }).format(instant);

  const anchorElongation = elongationAt(instant);
  const tithi = classifyTithi(anchorElongation);
  const startBoundary = tithi.number === 1 && tithi.paksha === "Shukla"
    ? 0
    : (tithi.paksha === "Shukla" ? tithi.number - 1 : tithi.number + 14) * 12;
  const endBoundary = normalizeDegrees(startBoundary + 12);
  const startOffset = signedAngularDifference(startBoundary, anchorElongation);
  const endOffset = signedAngularDifference(endBoundary, anchorElongation);

  const start = findBoundary(instant, anchorElongation, startOffset, -1);
  const end = findBoundary(instant, anchorElongation, endOffset, 1);
  const durationMinutes = (end.getTime() - start.getTime()) / 60000;
  if (!(durationMinutes > 0 && durationMinutes < 48 * 60)) {
    throw new RangeError("Calculated tithi duration is outside the supported 0-48 hour range.");
  }

  return {
    algorithm: TITHI_BOUNDARY_ALGORITHM,
    tithiStart: {
      utcInstant: start.toISOString(),
      localDateTime: formatLocalDateTime(start, timeZone),
      boundaryElongationDegrees: normalizeDegrees(startBoundary),
    },
    tithiEnd: {
      utcInstant: end.toISOString(),
      localDateTime: formatLocalDateTime(end, timeZone),
      boundaryElongationDegrees: endBoundary,
    },
    durationMinutes,
  };
}


export interface TithiTransition {
  utcInstant: string;
  localDateTime: string;
  fromPaksha: "Shukla" | "Krishna";
  fromNumber: number;
  fromName: string;
  toPaksha: "Shukla" | "Krishna";
  toNumber: number;
  toName: string;
}

export interface TithiTransitionSequence {
  algorithm: typeof TITHI_BOUNDARY_ALGORITHM;
  startUtc: string;
  endUtc: string;
  initial: ReturnType<typeof classifyTithi>;
  transitions: TithiTransition[];
  final: ReturnType<typeof classifyTithi>;
}

/** Enumerates every 12-degree Moon-Sun elongation transition in [start, end). */
export function calculateTithiTransitionsBetween(
  start: Date,
  end: Date,
  timeZone: string,
): TithiTransitionSequence {
  if (!(start instanceof Date) || !Number.isFinite(start.getTime()) ||
      !(end instanceof Date) || !Number.isFinite(end.getTime())) {
    throw new TypeError("Valid UTC start and end instants are required for tithi transitions.");
  }
  const intervalMs = end.getTime() - start.getTime();
  if (!(intervalMs > 0 && intervalMs <= 48 * 60 * 60 * 1000)) {
    throw new RangeError("Tithi transition interval must be greater than zero and no longer than 48 hours.");
  }
  new Intl.DateTimeFormat("en", { timeZone }).format(start);

  const initial = classifyTithi(elongationAt(start));
  const transitions: TithiTransition[] = [];
  let cursor = new Date(start);
  const maxTransitions = 6;
  while (transitions.length < maxTransitions) {
    const adjacent = calculateTithiBoundaries(cursor, timeZone);
    const boundaryMs = new Date(adjacent.tithiEnd.utcInstant).getTime();
    if (boundaryMs >= end.getTime()) break;
    if (!(boundaryMs > cursor.getTime())) {
      throw new Error("Tithi boundary iteration did not advance.");
    }
    const before = classifyTithi(elongationAt(new Date(boundaryMs - 2000)));
    const after = classifyTithi(elongationAt(new Date(boundaryMs + 2000)));
    transitions.push({
      utcInstant: adjacent.tithiEnd.utcInstant,
      localDateTime: adjacent.tithiEnd.localDateTime,
      fromPaksha: before.paksha,
      fromNumber: before.number,
      fromName: before.name,
      toPaksha: after.paksha,
      toNumber: after.number,
      toName: after.name,
    });
    cursor = new Date(boundaryMs + 2000);
  }
  if (transitions.length === maxTransitions) {
    throw new RangeError("Tithi transition count exceeded the supported safety limit.");
  }
  const final = classifyTithi(elongationAt(new Date(end.getTime() - 1)));
  return {
    algorithm: TITHI_BOUNDARY_ALGORITHM,
    startUtc: start.toISOString(),
    endUtc: end.toISOString(),
    initial,
    transitions,
    final,
  };
}
