import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLinearizedLahiriAyanamsha } from "./kundli-calculation";
import { compareLunarMonthRoot } from "./panchang-lunar-root-comparison";
import { LUNAR_MONTH_1982_1983_RESEARCH_EVENTS } from "./panchang-lunar-month-research-fixtures";

function normalize(value: number): number { return ((value % 360) + 360) % 360; }
function signedDifference(to: number, from: number): number {
  return ((normalize(to) - normalize(from) + 540) % 360) - 180;
}
function siderealSun(instant: Date): number {
  const tropical = calculateGeocentricTropicalLongitude("sun", instant).longitudeDegrees;
  return normalize(tropical - calculateLinearizedLahiriAyanamsha(instant));
}

/** Finds the next 30-degree sidereal solar ingress after anchor. Research only. */
export function findNextSiderealSolarIngress(anchor: Date): { utcInstant: string; enteredRashiIndex: number } {
  if (!(anchor instanceof Date) || !Number.isFinite(anchor.getTime())) throw new TypeError("Valid anchor instant required.");
  const initial = siderealSun(anchor);
  const enteredRashiIndex = (Math.floor(initial / 30) + 1) % 12;
  const targetOffset = signedDifference(enteredRashiIndex * 30, initial);
  if (!(targetOffset > 0)) throw new Error("Next solar ingress target must be ahead of anchor.");
  const value = (date: Date) => signedDifference(siderealSun(date), initial) - targetOffset;
  let left = new Date(anchor);
  let right: Date | undefined;
  for (let hours = 6; hours <= 45 * 24; hours += 6) {
    const candidate = new Date(anchor.getTime() + hours * 3600000);
    if (value(candidate) >= 0) { right = candidate; break; }
    left = candidate;
  }
  if (!right) throw new RangeError("Could not bracket next sidereal solar ingress within 45 days.");
  let upper: Date = right;
  while (upper.getTime() - left.getTime() > 1000) {
    const middle: Date = new Date(Math.floor((left.getTime() + upper.getTime()) / 2));
    if (value(middle) < 0) left = middle;
    else upper = middle;
  }
  return { utcInstant: new Date(Math.round((left.getTime() + upper.getTime()) / 2)).toISOString(), enteredRashiIndex };
}

/** Compares app-computed ingress roots to historical published candidate times. */
export function screenHistoricalSolarIngresses() {
  return LUNAR_MONTH_1982_1983_RESEARCH_EVENTS
    .filter(event => event.kind === "solar_ingress")
    .map(event => {
      const candidate = new Date(event.utcInstant);
      const calculated = findNextSiderealSolarIngress(new Date(candidate.getTime() - 2 * 86400000));
      if (calculated.enteredRashiIndex !== event.enteredRashiIndex ||
          Math.abs(Date.parse(calculated.utcInstant) - candidate.getTime()) > 3 * 86400000) {
        throw new Error("Unexpected ingress sequence near " + event.id);
      }
      return {
        ...compareLunarMonthRoot({
          eventId: event.id,
          publishedUtc: event.utcInstant,
          calculatedUtc: calculated.utcInstant,
          publishedPrecision: "one_minute",
          reference: {
            ephemeris: "Astronomy Engine application provider; not an independent reference",
            version: "2.1.19",
            timeScale: "UTC",
            convention: "Geocentric true ecliptic Sun longitude minus linearized mean Lahiri ayanamsha (TT); same application provider and 1-second bisection",
          },
        }),
        calculatedUtc: calculated.utcInstant,
        calculatedEnteredRashiIndex: calculated.enteredRashiIndex,
      };
    });
}