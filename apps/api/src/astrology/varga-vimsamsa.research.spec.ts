import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimsamsaResearch, VIMSAMSA_SEGMENT_DEGREES } from "./varga-vimsamsa.research";

test("D20 uses the documented modality-specific starting signs", () => {
  assert.equal(calculateVimsamsaResearch(1, 0).startingSign, 1);
  assert.equal(calculateVimsamsaResearch(2, 0).startingSign, 9);
  assert.equal(calculateVimsamsaResearch(3, 0).startingSign, 5);
  assert.equal(calculateVimsamsaResearch(4, 0).startingSign, 1);
});

test("D20 maps twenty equal portions sequentially from its start sign", () => {
  const movable = Array.from({ length: 20 }, (_, i) =>
    calculateVimsamsaResearch(1, i * VIMSAMSA_SEGMENT_DEGREES));
  assert.deepEqual(movable.map(x => x.vimsamsaSign),
    [1,2,3,4,5,6,7,8,9,10,11,12,1,2,3,4,5,6,7,8]);
  assert.equal(calculateVimsamsaResearch(2, 0).vimsamsaSign, 9);
  assert.equal(calculateVimsamsaResearch(3, 0).vimsamsaSign, 5);
});

test("D20 boundaries and within-segment degrees are stable", () => {
  const boundary = VIMSAMSA_SEGMENT_DEGREES;
  assert.equal(calculateVimsamsaResearch(1, boundary - 1e-8).segment, 1);
  assert.equal(calculateVimsamsaResearch(1, boundary).segment, 2);
  assert.equal(calculateVimsamsaResearch(1, 30 - 1e-8).segment, 20);
  assert.ok(Math.abs(calculateVimsamsaResearch(1, boundary / 2).vimsamsaDegree - 10) < 1e-9);
});

test("D20 rejects invalid signs and degrees", () => {
  assert.throws(() => calculateVimsamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateVimsamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateVimsamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateVimsamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateVimsamsaResearch(1, Number.NaN), /half-open interval/);
});
