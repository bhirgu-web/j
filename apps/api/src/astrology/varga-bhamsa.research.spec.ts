import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateBhamsaResearch, BHAMSA_SEGMENT_DEGREES } from "./varga-bhamsa.research";

test("D27 uses the elemental starting signs", () => {
  assert.deepEqual([1,2,3,4,5,6,7,8,9,10,11,12].map(sign => {
    const result = calculateBhamsaResearch(sign, 0);
    return [result.element, result.startingSign];
  }), [
    ["fire",1],["earth",4],["air",7],["water",10],
    ["fire",1],["earth",4],["air",7],["water",10],
    ["fire",1],["earth",4],["air",7],["water",10],
  ]);
});

test("D27 maps twenty-seven equal portions sequentially", () => {
  const signs = Array.from({ length: 27 }, (_, i) =>
    calculateBhamsaResearch(1, i * BHAMSA_SEGMENT_DEGREES).bhamsaSign);
  assert.deepEqual(signs, [1,2,3,4,5,6,7,8,9,10,11,12,1,2,3,4,5,6,7,8,9,10,11,12,1,2,3]);
});

test("D27 segment boundaries and within-segment degree are stable", () => {
  const boundary = BHAMSA_SEGMENT_DEGREES;
  assert.equal(calculateBhamsaResearch(1, boundary - 1e-8).segment, 1);
  assert.equal(calculateBhamsaResearch(1, boundary).segment, 2);
  assert.equal(calculateBhamsaResearch(1, 30 - 1e-8).segment, 27);
  assert.ok(Math.abs(calculateBhamsaResearch(1, boundary / 2).bhamsaDegree - 15) < 1e-8);
});

test("D27 rejects invalid signs and degrees", () => {
  assert.throws(() => calculateBhamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateBhamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateBhamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateBhamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateBhamsaResearch(1, Number.NaN), /half-open interval/);
});
