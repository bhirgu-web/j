import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculatePanchangLimbBoundaries } from "./panchang-limb-boundaries";

const MINUTE = 60_000;

function assertNear(actual: number, expected: number, tolerance: number): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance}ms of ${expected} (delta ${actual - expected}ms)`,
  );
}

test("finds Karana transitions on the six-degree elongation grid", () => {
  const anchor = new Date("2024-04-08T00:36:00.000Z");
  const result = calculatePanchangLimbBoundaries("karana", anchor, "Asia/Kolkata");

  // Independent Swiss Ephemeris 2.10.03 Moshier tithi fixture: 348-degree
  // elongation root at 2024-04-07 21:51:43 UTC. Since Karana boundaries are
  // every six degrees, this is also the previous Karana boundary.
  assertNear(
    new Date(result.previous.utcInstant).getTime(),
    new Date("2024-04-07T21:51:43.000Z").getTime(),
    5 * MINUTE,
  );
  assert.equal(result.previous.boundaryDegrees, 348);
  assert.equal(result.previous.beginsOrdinal, 59);
  assert.equal(result.segmentOrdinalAtInstant, 59);
  assert.equal(result.segmentNameAtInstant, "Chatushpada");
  assert.equal(result.next.boundaryDegrees, 354);
  assert.equal(result.next.beginsOrdinal, 60);
  assert.ok(new Date(result.previous.utcInstant) <= anchor);
  assert.ok(new Date(result.next.utcInstant) > anchor);
  assert.ok(result.durationMinutes > 0 && result.durationMinutes < 48 * 60);
  assert.match(result.previous.localDateTime, /GMT\+5:30$/);
  assert.match(result.next.localDateTime, /GMT\+5:30$/);
});

test("returns adjacent Yoga and Nakshatra boundaries with valid segment ordinals", () => {
  const anchor = new Date("2025-01-15T06:30:00.000Z");

  for (const limb of ["yoga", "nakshatra"] as const) {
    const result = calculatePanchangLimbBoundaries(limb, anchor, "Asia/Kolkata");
    assert.equal(result.algorithm, "panchang-limb-angular-bisection-v1");
    assert.equal(result.limb, limb);
    assert.ok(result.segmentOrdinalAtInstant >= 1 && result.segmentOrdinalAtInstant <= 27);
    assert.ok(result.previous.beginsOrdinal >= 1 && result.previous.beginsOrdinal <= 27);
    assert.ok(result.next.beginsOrdinal >= 1 && result.next.beginsOrdinal <= 27);
    assert.ok(Number.isFinite(result.previous.boundaryDegrees));
    assert.ok(Number.isFinite(result.next.boundaryDegrees));
    assert.ok(new Date(result.previous.utcInstant) <= anchor);
    assert.ok(new Date(result.next.utcInstant) > anchor);
    assert.ok(result.durationMinutes > 0 && result.durationMinutes < 48 * 60);
    assert.match(result.previous.localDateTime, /GMT\+5:30$/);
    assert.match(result.next.localDateTime, /GMT\+5:30$/);
  }
});

test("rejects invalid limb, instant and timezone", () => {
  const anchor = new Date("2025-01-15T06:30:00.000Z");
  assert.throws(
    () => calculatePanchangLimbBoundaries("unsupported" as never, anchor, "Asia/Kolkata"),
    /Unsupported Panchang limb/,
  );
  assert.throws(
    () => calculatePanchangLimbBoundaries("karana", new Date(Number.NaN), "Asia/Kolkata"),
    /valid UTC instant/,
  );
  assert.throws(
    () => calculatePanchangLimbBoundaries("yoga", anchor, "Not/A_Timezone"),
  );
});
