import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLinearizedLahiriAyanamsha } from "./kundli-calculation";
import { screenHistoricalNewMoons } from "./panchang-lunar-phase-screening";
import { screenHistoricalSolarIngresses } from "./panchang-solar-ingress-screening";
import { validateLunarMonthSequence } from "./panchang-lunar-month-sequence";
import { LUNAR_MONTH_1982_1983_RESEARCH_EVENTS } from "./panchang-lunar-month-research-fixtures";

function normalize(value: number): number { return ((value % 360) + 360) % 360; }
function solarRashiAt(instant: Date): number {
  const tropical = calculateGeocentricTropicalLongitude("sun", instant).longitudeDegrees;
  return Math.floor(normalize(tropical - calculateLinearizedLahiriAyanamsha(instant)) / 30);
}

/**
 * End-to-end research harness joining application-calculated new-moon and
 * sidereal-ingress roots to the bounded lunation sequence validator.
 * It deliberately reports candidates only and cannot certify calendar rules.
 */
export function screenHistoricalLunarMonthSequence() {
  const newMoonRoots = screenHistoricalNewMoons();
  const ingressRoots = screenHistoricalSolarIngresses();
  const moonEvents = LUNAR_MONTH_1982_1983_RESEARCH_EVENTS.filter(event => event.kind === "new_moon");
  const ingressEvents = LUNAR_MONTH_1982_1983_RESEARCH_EVENTS.filter(event => event.kind === "solar_ingress");
  const newMoons = newMoonRoots.map(root => {
    const event = moonEvents.find(candidate => candidate.id === root.eventId);
    if (!event) throw new Error("Missing published new moon metadata: " + root.eventId);
    const instant = new Date(root.eventId ? root.independentUtc ?? event.utcInstant : event.utcInstant);
    return { utcInstant: instant.toISOString(), solarRashiIndex: solarRashiAt(instant) };
  });
  const lastMoonMs = Date.parse(newMoons[newMoons.length - 1].utcInstant);
  const solarIngresses = ingressRoots
    .map(root => {
      const event = ingressEvents.find(candidate => candidate.id === root.eventId);
      if (!event) throw new Error("Missing published ingress metadata: " + root.eventId);
      return { utcInstant: root.independentUtc, rashiIndex: root.calculatedEnteredRashiIndex };
    })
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
