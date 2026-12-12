import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateShodasamsaResearch, SHODASAMSA_SEGMENT_DEGREES } from "./varga-shodasamsa.research";

test("D16 uses the documented modality-specific starting signs", () => {
  assert.equal(calculateShodasamsaResearch(1, 0).startingSign, 1);
  assert.equal(calculateShodasamsaResearch(2, 0).startingSign, 5);
  assert.equal(calculateShodasamsaResearch(3, 0).startingSign, 9);
  assert.equal(calculateShodasamsaResearch(4, 0).startingSign, 1);
});

test("D16 maps all sixteen equal portions sequentially from its start sign", () => {
  const movable = Array.from({ length: 16 }, (_, i) =>
    calculateShodasamsaResearch(1, i * SHODASAMSA_SEGMENT_DEGREES));
  assert.deepEqual(movable.map(x => x.shodasamsaSign),
    [1,2,3,4,5,6,7,8,9,10,11,12,1,2,3,4]);
  const fixed = calculateShodasamsaResearch(2, 0);
  const dual = calculateShodasamsaResearch(3, 0);
  assert.equal(fixed.shodasamsaSign, 5);
  assert.equal(dual.shodasamsaSign, 9);
});

test("D16 segment boundaries and within-segment degrees are stable", () => {
  const boundary = SHODASAMSA_SEGMENT_DEGREES;
  assert.equal(calculateShodasamsaResearch(1, boundary - 1e-8).segment, 1);
  assert.equal(calculateShodasamsaResearch(1, boundary).segment, 2);
  assert.equal(calculateShodasamsaResearch(1, 30 - 1e-8).segment, 16);
  assert.ok(Math.abs(calculateShodasamsaResearch(1, boundary / 2).shodasamsaDegree - 15) < 1e-9);
});

test("D16 rejects invalid signs and degrees", () => {
  assert.throws(() => calculateShodasamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateShodasamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateShodasamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateShodasamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateShodasamsaResearch(1, Number.NaN), /half-open interval/);
});
