import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLinearizedLahiriAyanamsha } from "./kundli-calculation";
import { calculatePanchangLimbBoundaries } from "./panchang-limb-boundaries";

function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
}

function angularDistance(left: number, right: number): number {
  const difference = Math.abs(normalizeDegrees(left) - normalizeDegrees(right));
  return Math.min(difference, 360 - difference);
}

function independentPosition(limb: "karana" | "yoga" | "nakshatra", instant: Date): number {
  const sun = calculateGeocentricTropicalLongitude("sun", instant);
  const moon = calculateGeocentricTropicalLongitude("moon", instant);
  if (limb === "karana") return normalizeDegrees(moon.longitudeDegrees - sun.longitudeDegrees);
  const ayanamsha = calculateLinearizedLahiriAyanamsha(instant);
  return normalizeDegrees(
    limb === "yoga"
      ? sun.longitudeDegrees + moon.longitudeDegrees - 2 * ayanamsha
      : moon.longitudeDegrees - ayanamsha,
  );
}

test("Panchang limb boundary algorithm is stable and versioned", () => {
  const result = calculatePanchangLimbBoundaries(
    new Date("2026-12-11T01:01:00.000Z"),
    "Asia/Kolkata",
  );
  assert.equal(result.algorithm, "geocentric-limb-boundary-bisection-v1");
});

test("Karana, Nitya Yoga and Nakshatra windows bracket the reference instant", () => {
  const instant = new Date("2026-12-11T01:01:00.000Z");
  const result = calculatePanchangLimbBoundaries(instant, "Asia/Kolkata");

  for (const window of [result.karana, result.yoga, result.nakshatra]) {
    const previous = Date.parse(window.previous.utcInstant);
    const next = Date.parse(window.next.utcInstant);
    assert.ok(previous <= instant.getTime(), `${window.limb}: previous boundary`);
    assert.ok(next >= instant.getTime(), `${window.limb}: next boundary`);
    assert.ok(next > previous, `${window.limb}: positive interval`);
    assert.ok(window.durationMinutes > 0 && window.durationMinutes < 48 * 60);
    assert.match(window.previous.localDateTime, /^\d{4}-\d{2}-\d{2} /);
    assert.match(window.next.localDateTime, /^\d{4}-\d{2}-\d{2} /);
  }
});

test("each calculated limb boundary agrees with its defining angular segment", () => {
  const instant = new Date("2026-12-11T01:01:00.000Z");
  const result = calculatePanchangLimbBoundaries(instant, "Asia/Kolkata");

  for (const window of [result.karana, result.yoga, result.nakshatra]) {
    for (const boundary of [window.previous, window.next]) {
      const atBoundary = independentPosition(window.limb, new Date(boundary.utcInstant));
      assert.ok(
        angularDistance(atBoundary, boundary.boundaryDegrees) < 0.001,
        `${window.limb} boundary residual ${angularDistance(atBoundary, boundary.boundaryDegrees)}°`,
      );
    }
  }
});

test("Karana uses six-degree segments and Yoga and Nakshatra use 27 equal segments", () => {
  const result = calculatePanchangLimbBoundaries(
    new Date("2026-12-11T01:01:00.000Z"),
    "Asia/Kolkata",
  );
  assert.ok(Math.abs(result.karana.previous.boundaryDegrees / 6 - Math.round(result.karana.previous.boundaryDegrees / 6)) < 1e-9);
  assert.ok(Math.abs(result.yoga.previous.boundaryDegrees / (360 / 27) - Math.round(result.yoga.previous.boundaryDegrees / (360 / 27))) < 1e-9);
  assert.ok(Math.abs(result.nakshatra.previous.boundaryDegrees / (360 / 27) - Math.round(result.nakshatra.previous.boundaryDegrees / (360 / 27))) < 1e-9);
});

test("Panchang limb boundary calculation rejects invalid instants and timezones", () => {
  assert.throws(
    () => calculatePanchangLimbBoundaries(new Date(Number.NaN), "Asia/Kolkata"),
    /valid UTC instant/,
  );
  assert.throws(
    () => calculatePanchangLimbBoundaries(new Date("2026-12-11T01:01:00.000Z"), "Not/A_Timezone"),
  );
});
