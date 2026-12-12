import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateNakshatraBoundaries } from "./panchang-nakshatra-boundaries";

test("finds adjacent sidereal nakshatra boundaries around the anchor", () => {
  const anchor = new Date("2024-04-08T00:36:00.000Z");
  const result = calculateNakshatraBoundaries(anchor, "Asia/Kolkata");
  const start = Date.parse(result.nakshatraStart.utcInstant);
  const end = Date.parse(result.nakshatraEnd.utcInstant);
  assert.ok(start < anchor.getTime());
  assert.ok(anchor.getTime() < end);
  assert.ok(result.durationMinutes > 1000 && result.durationMinutes < 1700);
  assert.match(result.nakshatraStart.localDateTime, /UTC\+05:30$/);
  assert.match(result.nakshatraEnd.localDateTime, /UTC\+05:30$/);
});

test("rejects invalid instant and timezone", () => {
  assert.throws(() => calculateNakshatraBoundaries(new Date(Number.NaN), "Asia/Kolkata"), /valid UTC instant/);
  assert.throws(() => calculateNakshatraBoundaries(new Date("2024-04-08T00:36:00.000Z"), "Not/AZone"));
});
