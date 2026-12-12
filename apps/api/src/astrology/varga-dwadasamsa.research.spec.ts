import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateDwadasamsaResearch } from "./varga-dwadasamsa.research";

test("D12 counts twelve equal portions from the natal sign", () => {
  const values = Array.from({ length: 12 }, (_, i) => calculateDwadasamsaResearch(4, i * 2.5));
  assert.deepEqual(values.map(x => x.dwadasamsaSign), [4,5,6,7,8,9,10,11,12,1,2,3]);
  assert.equal(values[0].startingSign, 4);
});

test("D12 exact boundaries and within-segment degrees are stable", () => {
  assert.equal(calculateDwadasamsaResearch(3, 2.5 - 1e-8).segment, 1);
  assert.equal(calculateDwadasamsaResearch(3, 2.5).segment, 2);
  assert.equal(calculateDwadasamsaResearch(3, 30 - 1e-8).segment, 12);
  assert.ok(Math.abs(calculateDwadasamsaResearch(3, 3.75).dwadasamsaDegree - 15) < 1e-10);
});

test("D12 rejects invalid sign and degree inputs", () => {
  assert.throws(() => calculateDwadasamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateDwadasamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateDwadasamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateDwadasamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateDwadasamsaResearch(1, Number.NaN), /half-open interval/);
});
