import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateChaturvimsamsaResearch, CHATURVIMSAMSA_SEGMENT_DEGREES } from "./varga-chaturvimsamsa.research";

test("D24 uses Leo for odd signs and Cancer for even signs", () => {
  assert.equal(calculateChaturvimsamsaResearch(1, 0).startingSign, 5);
  assert.equal(calculateChaturvimsamsaResearch(2, 0).startingSign, 4);
  assert.equal(calculateChaturvimsamsaResearch(12, 0).startingSign, 4);
});

test("D24 advances through twenty-four equal portions", () => {
  const signs = Array.from({ length: 24 }, (_, i) =>
    calculateChaturvimsamsaResearch(1, i * CHATURVIMSAMSA_SEGMENT_DEGREES).chaturvimsamsaSign);
  assert.deepEqual(signs, [5,6,7,8,9,10,11,12,1,2,3,4,5,6,7,8,9,10,11,12,1,2,3,4]);
});

test("D24 segment boundaries and within-segment degrees are correct", () => {
  const boundary = CHATURVIMSAMSA_SEGMENT_DEGREES;
  assert.equal(calculateChaturvimsamsaResearch(1, boundary - 1e-8).segment, 1);
  assert.equal(calculateChaturvimsamsaResearch(1, boundary).segment, 2);
  assert.equal(calculateChaturvimsamsaResearch(1, 30 - 1e-8).segment, 24);
  assert.ok(Math.abs(calculateChaturvimsamsaResearch(1, boundary / 2).chaturvimsamsaDegree - 15) < 1e-8);
});

test("D24 rejects invalid signs and degrees", () => {
  assert.throws(() => calculateChaturvimsamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateChaturvimsamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateChaturvimsamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateChaturvimsamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateChaturvimsamsaResearch(1, Number.NaN), /half-open interval/);
});
