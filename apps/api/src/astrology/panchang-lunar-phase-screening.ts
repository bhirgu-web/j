import { calculateTithiBoundaries } from "./panchang-tithi-boundaries";
import { compareLunarMonthRoot } from "./panchang-lunar-root-comparison";
import { LUNAR_MONTH_1982_1983_RESEARCH_EVENTS } from "./panchang-lunar-month-research-fixtures";

/** Application-only phase screening. Not an independent ephemeris or release gate. */
export function screenHistoricalNewMoons() {
  return LUNAR_MONTH_1982_1983_RESEARCH_EVENTS
    .filter(event => event.kind === "new_moon")
    .map(event => {
      const anchor = new Date(Date.parse(event.utcInstant) + 60 * 60 * 1000);
      const calculatedUtc = calculateTithiBoundaries(anchor, "UTC").tithiStart.utcInstant;
      if (Math.abs(Date.parse(calculatedUtc) - Date.parse(event.utcInstant)) > 2 * 60 * 60 * 1000) {
        throw new Error("Expected a nearby new-moon boundary for " + event.id);
      }
      return {
        ...compareLunarMonthRoot({
          eventId: event.id,
          publishedUtc: event.utcInstant,
          calculatedUtc: calculatedUtc,
          publishedPrecision: event.source.publishedPrecision === "one_second" ? "one_second" : "one_minute",
          reference: {
            ephemeris: "Astronomy Engine application provider; not an independent reference",
            version: "2.1.19",
            timeScale: "UTC",
            convention: "Geocentric tropical Moon minus Sun; same application provider and tithi-boundary bisection (1 second bracket)",
          },
        }),
        calculatedUtc,
      };
    });
}