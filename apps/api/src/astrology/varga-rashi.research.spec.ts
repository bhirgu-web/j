import assert from "node:assert/strict";
import test from "node:test";
import { calculateRashiD1Research } from "./varga-rashi.research";

test("D1 preserves the supplied sidereal longitude", () => {
  const result = calculateRashiD1Research(45.25);
  assert.equal(result.longitudeDegrees, 45.25);
  assert.equal(result.signIndex, 1);
  assert.equal(result.degreeInSign, 15.25);
});

test("D1 assigns exact sign boundaries to the following sign", () => {
  assert.deepEqual(
    [0, 30, 60, 330].map((longitude) => calculateRashiD1Research(longitude).signIndex),
    [0, 1, 2, 11],
  );
});

test("D1 preserves near-360 values without wrapping", () => {
  const result = calculateRashiD1Research(359.999999);
  assert.equal(result.signIndex, 11);
  assert.ok(result.degreeInSign < 30);
});

test("D1 rejects invalid longitudes", () => {
  for (const value of [-1, 360, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => calculateRashiD1Research(value), /longitudeDegrees/);
  }
});
