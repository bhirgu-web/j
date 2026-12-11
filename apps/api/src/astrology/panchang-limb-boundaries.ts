import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLinearizedLahiriAyanamsha } from "./kundli-calculation";

export const PANCHANG_LIMB_BOUNDARY_ALGORITHM = "geocentric-limb-boundary-bisection-v1";

export type PanchangLimb = "karana" | "yoga" | "nakshatra";

export interface PanchangLimbBoundary {
  utcInstant: string;
  localDateTime: string;
  boundaryDegrees: number;
}

export interface PanchangLimbBoundaryWindow {
  limb: PanchangLimb;
  segmentIndex: number;
  previous: PanchangLimbBoundary;
  next: PanchangLimbBoundary;
  durationMinutes: number;
}

export interface PanchangLimbBoundariesResult {
  algorithm: typeof PANCHANG_LIMB_BOUNDARY_ALGORITHM;
  karana: PanchangLimbBoundaryWindow;
  yoga: PanchangLimbBoundaryWindow;
  nakshatra: PanchangLimbBoundaryWindow;
}

const SEGMENTS: Record<PanchangLimb, number> = {
  karana: 6,
  yoga: 360 / 27,
  nakshatra: 360 / 27,
};

function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
}

function signedAngularDifference(to: number, from: number): number {
  return ((normalizeDegrees(to) - normalizeDegrees(from) + 540) % 360) - 180;
}

function limbPosition(limb: PanchangLimb, instant: Date): number {
  const sun = calculateGeocentricTropicalLongitude("sun", instant);
  const moon = calculateGeocentricTropicalLongitude("moon", instant);
  if (limb === "karana") {
    return normalizeDegrees(moon.longitudeDegrees - sun.longitudeDegrees);
  }
  const ayanamsha = calculateLinearizedLahiriAyanamsha(instant);
  if (limb === "yoga") {
    return normalizeDegrees(sun.longitudeDegrees + moon.longitudeDegrees - 2 * ayanamsha);
  }
  return normalizeDegrees(moon.longitudeDegrees - ayanamsha);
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
 * Brackets one adjacent limb boundary and refines it to one-second precision.
 * The signed angular displacement is measured from the anchor, so 0/360
 * wrap-around does not change which side of the boundary is being searched.
 */
function findBoundary(
  limb: PanchangLimb,
  anchor: Date,
  anchorPosition: number,
  targetOffset: number,
  direction: -1 | 1,
): Date {
  const valueAt = (instant: Date): number =>
    signedAngularDifference(limbPosition(limb, instant), anchorPosition) - targetOffset;

  const atAnchor = valueAt(anchor);
  if (Math.abs(atAnchor) < 1e-10) return new Date(anchor);

  let near = new Date(anchor);
  let nearValue = atAnchor;
  const stepMs = 3 * 60 * 60 * 1000;
  const maxSteps = 16; // 48 hours covers the slowest 27-part limb transition.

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
  if (!far) {
    throw new RangeError(`Could not bracket the adjacent ${limb} boundary within 48 hours.`);
  }

  let left = direction < 0 ? far : near;
  let right = direction < 0 ? near : far;
  let leftValue = direction < 0 ? farValue : nearValue;

  while (right.getTime() - left.getTime() > 1000) {
    const middle = new Date(Math.floor((left.getTime() + right.getTime()) / 2));
    const middleValue = valueAt(middle);
    if ((leftValue <= 0 && middleValue <= 0) || (leftValue >= 0 && middleValue >= 0)) {
      left = middle;
      leftValue = middleValue;
    } else {
      right = middle;
    }
  }
  return new Date(Math.round((left.getTime() + right.getTime()) / 2));
}

function calculateLimbWindow(
  limb: PanchangLimb,
  instant: Date,
  timeZone: string,
): PanchangLimbBoundaryWindow {
  const segmentDegrees = SEGMENTS[limb];
  const position = limbPosition(limb, instant);
  const segmentIndex = Math.min(
    Math.round(360 / segmentDegrees) - 1,
    Math.floor((position + 1e-10) / segmentDegrees),
  );
  const previousDegrees = normalizeDegrees(segmentIndex * segmentDegrees);
  const nextDegrees = normalizeDegrees((segmentIndex + 1) * segmentDegrees);
  const previousOffset = signedAngularDifference(previousDegrees, position);
  const nextOffset = signedAngularDifference(nextDegrees, position);
  const previous = findBoundary(limb, instant, position, previousOffset, -1);
  const next = findBoundary(limb, instant, position, nextOffset, 1);
  const durationMinutes = (next.getTime() - previous.getTime()) / 60000;

  if (!(durationMinutes > 0 && durationMinutes < 48 * 60)) {
    throw new RangeError(`Calculated ${limb} duration is outside the supported 0-48 hour range.`);
  }

  return {
    limb,
    segmentIndex: segmentIndex + 1,
    previous: {
      utcInstant: previous.toISOString(),
      localDateTime: formatLocalDateTime(previous, timeZone),
      boundaryDegrees: previousDegrees,
    },
    next: {
      utcInstant: next.toISOString(),
      localDateTime: formatLocalDateTime(next, timeZone),
      boundaryDegrees: nextDegrees,
    },
    durationMinutes,
  };
}

/**
 * Calculates the active Karana, Nitya Yoga and Nakshatra transition window.
 * Root-finding is performed in UTC; the supplied IANA timezone is display-only.
 * The result inherits the research-only status of the current Lahiri model.
 */
export function calculatePanchangLimbBoundaries(
  instant: Date,
  timeZone: string,
): PanchangLimbBoundariesResult {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError("A valid UTC instant is required for Panchang limb boundaries.");
  }
  if (typeof timeZone !== "string" || !timeZone.trim()) {
    throw new TypeError("An IANA timezone is required for Panchang limb boundary display.");
  }
  new Intl.DateTimeFormat("en", { timeZone }).format(instant);

  return {
    algorithm: PANCHANG_LIMB_BOUNDARY_ALGORITHM,
    karana: calculateLimbWindow("karana", instant, timeZone),
    yoga: calculateLimbWindow("yoga", instant, timeZone),
    nakshatra: calculateLimbWindow("nakshatra", instant, timeZone),
  };
}
