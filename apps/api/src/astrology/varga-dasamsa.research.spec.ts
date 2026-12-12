import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateDasamsaResearch } from "./varga-dasamsa.research";

test("D10 odd signs count from self and even signs from ninth sign", () => {
  const odd = Array.from({ length: 10 }, (_, i) => calculateDasamsaResearch(1, i * 3));
  const even = Array.from({ length: 10 }, (_, i) => calculateDasamsaResearch(2, i * 3));
  assert.deepEqual(odd.map(x => x.dasamsaSign), [1,2,3,4,5,6,7,8,9,10]);
  assert.deepEqual(even.map(x => x.dasamsaSign), [10,11,12,1,2,3,4,5,6,7]);
  assert.equal(odd[0].startingSign, 1);
  assert.equal(even[0].startingSign, 10);
});

test("D10 boundaries and within-segment degrees are stable", () => {
  assert.equal(calculateDasamsaResearch(3, 3 - 1e-8).segment, 1);
  assert.equal(calculateDasamsaResearch(3, 3).segment, 2);
  assert.equal(calculateDasamsaResearch(3, 30 - 1e-8).segment, 10);
  assert.ok(Math.abs(calculateDasamsaResearch(3, 4.5).dasamsaDegree - 15) < 1e-10);
});

test("D10 rejects invalid sign and degree inputs", () => {
  assert.throws(() => calculateDasamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateDasamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateDasamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateDasamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateDasamsaResearch(1, Number.NaN), /half-open interval/);
});
