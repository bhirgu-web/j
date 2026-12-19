import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLinearizedLahiriAyanamsha } from "./kundli-calculation";
import { screenHistoricalNewMoons } from "./panchang-lunar-phase-screening";
import { screenHistoricalSolarIngresses } from "./panchang-solar-ingress-screening";
import { validateLunarMonthSequence } from "./panchang-lunar-month-sequence";

/** Returns the sidereal solar sign at a calculated new-moon instant. */
function solarRashiAt(instant: Date): number {
  const tropical = calculateGeocentricTropicalLongitude("sun", instant).longitudeDegrees;
  const sidereal = ((tropical - calculateLinearizedLahiriAyanamsha(instant)) % 360 + 360) % 360;
  return Math.floor(sidereal / 30);
}

/**
 * End-to-end research harness joining application-calculated new-moon and
 * sidereal-ingress roots to the bounded lunation sequence validator.
 * It deliberately reports candidates only and cannot certify calendar rules.
 */
export function screenHistoricalLunarMonthSequence() {
  const newMoonRoots = screenHistoricalNewMoons();
  const ingressRoots = screenHistoricalSolarIngresses();
  const newMoons = newMoonRoots.map(root => ({
    utcInstant: root.calculatedUtc,
    solarRashiIndex: solarRashiAt(new Date(root.calculatedUtc)),
  }));
  const lastMoonMs = Date.parse(newMoons[newMoons.length - 1].utcInstant);
  const solarIngresses = ingressRoots
    .map(root => ({ utcInstant: root.calculatedUtc, rashiIndex: root.calculatedEnteredRashiIndex }))
    .filter(event => Date.parse(event.utcInstant) <= lastMoonMs);

  const intervals = validateLunarMonthSequence({ newMoons, solarIngresses });
  return {
    releaseStatus: "research_only" as const,
    eventRootCounts: { newMoons: newMoonRoots.length, solarIngresses: ingressRoots.length },
    rootScreening: {
      newMoons: newMoonRoots.map(({ eventId, deltaSeconds, withinPublishedUnit }) => ({ eventId, deltaSeconds, withinPublishedUnit })),
      solarIngresses: ingressRoots.map(({ eventId, deltaSeconds, withinPublishedUnit }) => ({ eventId, deltaSeconds, withinPublishedUnit })),
    },
    intervals,
    limitations: [
      "Application engine is compared to published candidates, not an independent high-precision ephemeris.",
      "Linearized Lahiri ayanamsha and Astronomy Engine roots are not release-certified.",
      "Kshaya candidate does not assign the skipped month name or regional calendar convention.",
      "Regional labels, observance dates and festival rules are not inferred.",
    ],
  };
}