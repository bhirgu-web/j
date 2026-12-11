import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLinearizedLahiriAyanamsha, classifySiderealCoordinate } from "./kundli-calculation";
import { classifyKarana, classifyNityaYoga } from "./panchang-classifiers";

export const PANCHANG_LIMB_BOUNDARY_ALGORITHM = "panchang-limb-angular-bisection-v1";

export type PanchangLimb = "karana" | "yoga" | "nakshatra";

export interface PanchangLimbBoundary {
  utcInstant: string;
  localDateTime: string;
  boundaryDegrees: number;
  /** One-based ordinal of the segment that begins at this boundary. */
  beginsOrdinal: number;
}

export interface PanchangLimbBoundaryResult {
  algorithm: typeof PANCHANG_LIMB_BOUNDARY_ALGORITHM;
  limb: PanchangLimb;
  segmentOrdinalAtInstant: number;
  segmentNameAtInstant: string;
  previous: PanchangLimbBoundary;
  next: PanchangLimbBoundary;
  durationMinutes: number;
}

/** Returns the signed shortest angular displacement in [-180, 180). */
function signedAngularDifference(to: number, from: number): number {
  return ((normalizeDegrees(to) - normalizeDegrees(from) + 540) % 360) - 180;
}

function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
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

function coordinateAt(limb: PanchangLimb, instant: Date): number {
  const sun = calculateGeocentricTropicalLongitude("sun", instant).longitudeDegrees;
  const moon = calculateGeocentricTropicalLongitude("moon", instant).longitudeDegrees;
  if (limb === "karana") return normalizeDegrees(moon - sun);

  const ayanamsha = calculateLinearizedLahiriAyanamsha(instant);
  if (limb === "yoga") return normalizeDegrees(sun + moon - 2 * ayanamsha);
  return normalizeDegrees(moon - ayanamsha);
}

function segmentSize(limb: PanchangLimb): number {
  return limb === "karana" ? 6 : 360 / 27;
}

function segmentName(limb: PanchangLimb, instant: Date): { ordinal: number; name: string } {
  const sun = calculateGeocentricTropicalLongitude("sun", instant).longitudeDegrees;
  const moon = calculateGeocentricTropicalLongitude("moon", instant).longitudeDegrees;
  if (limb === "karana") {
    const value = classifyKarana(moon - sun);
    return { ordinal: value.ordinal, name: value.name };
  }
  if (limb === "yoga") {
    const value = classifyNityaYoga(sun, moon, instant);
    return { ordinal: value.ordinal, name: value.name };
  }
  const ayanamsha = calculateLinearizedLahiriAyanamsha(instant);
  const value = classifySiderealCoordinate(moon - ayanamsha);
  return { ordinal: value.nakshatraIndex, name: value.nakshatra };
}

/**
 * Brackets and bisects one adjacent angular boundary in UTC. The angular
 * coordinate is unwrapped against its anchor so the 0/360 transition is safe.
 * A 3-hour scan is used only to bracket; bisection refines to one second.
 */
function findBoundary(
  anchor: Date,
  anchorCoordinate: number,
  targetOffset: number,
  direction: -1 | 1,
  coordinate: (instant: Date) => number,
): Date {
  const valueAt = (instant: Date): number =>
    signedAngularDifference(coordinate(instant), anchorCoordinate) - targetOffset;

  const atAnchor = valueAt(anchor);
  if (Math.abs(atAnchor) < 1e-10) return new Date(anchor);

  let near = new Date(anchor);
  let nearValue = atAnchor;
  const stepMs = 3 * 60 * 60 * 1000;
  const maxSteps = 16;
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
  if (!far) throw new RangeError(`Could not bracket adjacent ${direction < 0 ? "previous" : "next"} Panchang limb boundary within 48 hours.`);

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

function makeBoundary(
  instant: Date,
  timeZone: string,
  boundaryDegrees: number,
  beginsOrdinal: number,
): PanchangLimbBoundary {
  return {
    utcInstant: instant.toISOString(),
    localDateTime: formatLocalDateTime(instant, timeZone),
    boundaryDegrees,
    beginsOrdinal,
  };
}

/**
 * Returns the previous and next transition around an instant for Karana,
 * Nitya Yoga or Nakshatra. Timezone affects display only; all calculations
 * and root-finding use UTC instants. This is research-only and uses the
 * project's preliminary linearized Lahiri model for sidereal limbs.
 */
export function calculatePanchangLimbBoundaries(
  limb: PanchangLimb,
  instant: Date,
  timeZone: string,
): PanchangLimbBoundaryResult {
  if (limb !== "karana" && limb !== "yoga" && limb !== "nakshatra") {
    throw new TypeError("Unsupported Panchang limb.");
  }
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError("A valid UTC instant is required for Panchang limb boundaries.");
  }
  if (typeof timeZone !== "string" || !timeZone.trim()) {
    throw new TypeError("An IANA timezone is required for Panchang limb boundary display.");
  }
  new Intl.DateTimeFormat("en", { timeZone }).format(instant);

  const size = segmentSize(limb);
  const coordinate = (value: Date) => coordinateAt(limb, value);
  const anchorCoordinate = coordinate(instant);
  const active = segmentName(limb, instant);
  const segmentCount = Math.round(360 / size);
  const segmentIndex = active.ordinal - 1;
  if (segmentIndex < 0 || segmentIndex >= segmentCount) {
    throw new Error("Panchang classifier returned an invalid segment ordinal.");
  }
  const startDegrees = normalizeDegrees(segmentIndex * size);
  const endDegrees = normalizeDegrees((segmentIndex + 1) * size);
  const startOffset = signedAngularDifference(startDegrees, anchorCoordinate);
  const endOffset = signedAngularDifference(endDegrees, anchorCoordinate);

  const previous = findBoundary(instant, anchorCoordinate, startOffset, -1, coordinate);
  const next = findBoundary(instant, anchorCoordinate, endOffset, 1, coordinate);
  const nextOrdinal = (segmentIndex + 1) % (360 / size) + 1;
  const previousOrdinal = segmentIndex + 1;
  const durationMinutes = (next.getTime() - previous.getTime()) / 60_000;

  if (!(durationMinutes > 0 && durationMinutes < 48 * 60)) {
    throw new RangeError("Calculated Panchang limb duration is outside the supported 0-48 hour range.");
  }

  return {
    algorithm: PANCHANG_LIMB_BOUNDARY_ALGORITHM,
    limb,
    segmentOrdinalAtInstant: active.ordinal,
    segmentNameAtInstant: active.name,
    previous: makeBoundary(previous, timeZone, startDegrees, previousOrdinal),
    next: makeBoundary(next, timeZone, endDegrees, nextOrdinal),
    durationMinutes,
  };
}


export interface PanchangLimbTransition {
  utcInstant: string;
  localDateTime: string;
  boundaryDegrees: number;
  fromOrdinal: number;
  fromName: string;
  toOrdinal: number;
  toName: string;
}

export interface PanchangLimbTransitionSequence {
  algorithm: typeof PANCHANG_LIMB_BOUNDARY_ALGORITHM;
  limb: PanchangLimb;
  startUtc: string;
  endUtc: string;
  initialOrdinal: number;
  initialName: string;
  transitions: PanchangLimbTransition[];
  finalOrdinal: number;
  finalName: string;
}

/**
 * Enumerates every limb change in the half-open UTC interval [start, end).
 * Use local sunrise and the following local sunrise as the interval for a
 * local Hindu day. An event exactly at sunrise is reflected in the initial
 * classification, not duplicated as an in-day transition.
 */
export function calculatePanchangLimbTransitionsBetween(
  limb: PanchangLimb,
  start: Date,
  end: Date,
  timeZone: string,
): PanchangLimbTransitionSequence {
  if (limb !== "karana" && limb !== "yoga" && limb !== "nakshatra") {
    throw new TypeError("Unsupported Panchang limb.");
  }
  if (!(start instanceof Date) || !Number.isFinite(start.getTime()) ||
      !(end instanceof Date) || !Number.isFinite(end.getTime())) {
    throw new TypeError("Valid UTC start and end instants are required.");
  }
  const intervalMs = end.getTime() - start.getTime();
  if (!(intervalMs > 0 && intervalMs <= 48 * 60 * 60 * 1000)) {
    throw new RangeError("Panchang limb sequence interval must be greater than zero and no longer than 48 hours.");
  }
  if (typeof timeZone !== "string" || !timeZone.trim()) {
    throw new TypeError("An IANA timezone is required for Panchang limb transition display.");
  }
  new Intl.DateTimeFormat("en", { timeZone }).format(start);

  const initial = segmentName(limb, start);
  const transitions: PanchangLimbTransition[] = [];
  let cursor = new Date(start);
  const maxTransitions = 20;

  while (transitions.length < maxTransitions) {
    const adjacent = calculatePanchangLimbBoundaries(limb, cursor, timeZone);
    const boundaryMs = new Date(adjacent.next.utcInstant).getTime();
    if (boundaryMs >= end.getTime()) break;
    if (!(boundaryMs > cursor.getTime())) {
      throw new Error("Panchang limb boundary iteration did not advance.");
    }

    const before = segmentName(limb, new Date(boundaryMs - 2000));
    const after = segmentName(limb, new Date(boundaryMs + 2000));
    transitions.push({
      utcInstant: adjacent.next.utcInstant,
      localDateTime: adjacent.next.localDateTime,
      boundaryDegrees: adjacent.next.boundaryDegrees,
      fromOrdinal: before.ordinal,
      fromName: before.name,
      toOrdinal: after.ordinal,
      toName: after.name,
    });
    cursor = new Date(boundaryMs + 2000);
  }

  if (transitions.length === maxTransitions) {
    throw new RangeError("Panchang limb transition count exceeded the supported safety limit.");
  }
  const finalInstant = new Date(Math.max(start.getTime(), end.getTime() - 1));
  const final = segmentName(limb, finalInstant);
  return {
    algorithm: PANCHANG_LIMB_BOUNDARY_ALGORITHM,
    limb,
    startUtc: start.toISOString(),
    endUtc: end.toISOString(),
    initialOrdinal: initial.ordinal,
    initialName: initial.name,
    transitions,
    finalOrdinal: final.ordinal,
    finalName: final.name,
  };
}
