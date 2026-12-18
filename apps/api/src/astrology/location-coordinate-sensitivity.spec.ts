import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateLocalSunrise, calculateLocalSunset } from "./local-sunrise";
import { calculateTropicalAscendant } from "./kundli-calculation";

const dates = ["2026-03-20", "2026-06-21", "2026-09-22", "2026-12-21"] as const;
const pairs = [
  {
    label: "Kaithwara 10437645 / 10437646",
    a: { latitude: 27.58494, longitude: 77.12892 },
    b: { latitude: 27.58853, longitude: 77.13726 },
  },
  {
    label: "Kaithwara 10437645 / 10437647",
    a: { latitude: 27.58494, longitude: 77.12892 },
    b: { latitude: 27.59384, longitude: 77.13211 },
  },
  {
    label: "Kaithwara 10437646 / 10437647",
    a: { latitude: 27.58853, longitude: 77.13726 },
    b: { latitude: 27.59384, longitude: 77.13211 },
  },
  {
    label: "Ajan Nagla Kalan / Nagla Khurd",
    a: { latitude: 27.34407, longitude: 77.49948 },
    b: { latitude: 27.34087, longitude: 77.49882 },
  },
] as const;

function angularDifferenceDegrees(a: number, b: number): number {
  return Math.abs((((a - b) % 360) + 540) % 360 - 180);
}

/**
 * Diagnostic only: exercise the exact application Astronomy Engine sunrise,
 * sunset and ascendant functions for the currently reviewed nearby-place pairs.
 * No universal acceptance tolerance is set by this test; the measurements are
 * emitted to CI logs for review and must not be generalized to other locations.
 */
test("reports exact-engine solar and ascendant sensitivity for reviewed Deeg coordinate pairs", () => {
  const measurements: Array<Record<string, string | number>> = [];

  for (const pair of pairs) {
    for (const localDate of dates) {
      const inputA = {
        localDate,
        timeZone: "Asia/Kolkata",
        ...pair.a,
      };
      const inputB = {
        localDate,
        timeZone: "Asia/Kolkata",
        ...pair.b,
      };
      const sunriseA = calculateLocalSunrise(inputA);
      const sunriseB = calculateLocalSunrise(inputB);
      const sunsetA = calculateLocalSunset(inputA);
      const sunsetB = calculateLocalSunset(inputB);

      assert.ok(sunriseA, `missing sunrise for ${pair.label} A on ${localDate}`);
      assert.ok(sunriseB, `missing sunrise for ${pair.label} B on ${localDate}`);
      assert.ok(sunsetA, `missing sunset for ${pair.label} A on ${localDate}`);
      assert.ok(sunsetB, `missing sunset for ${pair.label} B on ${localDate}`);

      const noonUtc = new Date(`${localDate}T06:30:00.000Z`);
      const ascendantA = calculateTropicalAscendant(noonUtc, pair.a.latitude, pair.a.longitude);
      const ascendantB = calculateTropicalAscendant(noonUtc, pair.b.latitude, pair.b.longitude);

      measurements.push({
        pair: pair.label,
        localDate,
        sunriseDeltaSeconds: Math.round(((Date.parse(sunriseB.utcInstant) - Date.parse(sunriseA.utcInstant)) / 1000) * 10) / 10,
        sunsetDeltaSeconds: Math.round(((Date.parse(sunsetB.utcInstant) - Date.parse(sunsetA.utcInstant)) / 1000) * 10) / 10,
        tropicalAscendantDeltaDegrees: Math.round(angularDifferenceDegrees(ascendantA, ascendantB) * 1e6) / 1e6,
      });
    }
  }

  assert.equal(measurements.length, pairs.length * dates.length);
  assert.ok(measurements.every((item) =>
    Number.isFinite(item.sunriseDeltaSeconds) &&
    Number.isFinite(item.sunsetDeltaSeconds) &&
    Number.isFinite(item.tropicalAscendantDeltaDegrees)
  ));
  console.log("DEEG_COORDINATE_SENSITIVITY_EXACT_ENGINE", JSON.stringify(measurements));
});
