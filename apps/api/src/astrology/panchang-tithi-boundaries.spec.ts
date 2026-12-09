import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateTithiBoundaries } from "./panchang-tithi-boundaries";

const MINUTE = 60_000;

function assertNear(actual: number, expected: number, tolerance: number): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance}ms of ${expected} (delta ${actual - expected}ms)`,
  );
}

test("finds Amavasya boundaries across the 360/0-degree wrap", () => {
  // Independent reference: Swiss Ephemeris 2.10.03, calc_ut with default
  // flags (Moshier fallback), geocentric apparent tropical Moon-Sun longitude.
  // Roots are the 348-degree and 360-degree elongation crossings.
  const result = calculateTithiBoundaries(
    new Date("2024-04-08T00:36:00.000Z"),
    "Asia/Kolkata",
  );

  assertNear(
    new Date(result.tithiStart.utcInstant).getTime(),
    new Date("2024-04-07T21:51:44.000Z").getTime(),
    5 * MINUTE,
  );
  assertNear(
    new Date(result.tithiEnd.utcInstant).getTime(),
    new Date("2024-04-08T18:20:55.000Z").getTime(),
    5 * MINUTE,
  );
  assert.equal(result.tithiStart.boundaryElongationDegrees, 348);
  assert.equal(result.tithiEnd.boundaryElongationDegrees, 0);
  assert.match(result.tithiStart.localDateTime, /^2024-04-08 03:2/);
  assert.match(result.tithiEnd.localDateTime, /^2024-04-08 23:5/);
  assert.match(result.tithiStart.localDateTime, /GMT\+5:30$/);
  assert.match(result.tithiEnd.localDateTime, /GMT\+5:30$/);

  const dstFold = calculateTithiBoundaries(
    new Date("2020-11-01T06:30:00.000Z"),
    "America/New_York",
  );
  assert.match(dstFold.tithiStart.localDateTime, /GMT-0?[45]$/);
  assert.match(dstFold.tithiEnd.localDateTime, /GMT-0?[45]$/);
  assert.ok(result.durationMinutes > 20 * 60 && result.durationMinutes < 22 * 60);
});

test("rejects invalid instants and timezones", () => {
  assert.throws(
    () => calculateTithiBoundaries(new Date(Number.NaN), "Asia/Kolkata"),
    /valid UTC instant/,
  );
  assert.throws(
    () => calculateTithiBoundaries(new Date("2024-04-08T00:36:00.000Z"), "Not/A_Timezone"),
  );
});
