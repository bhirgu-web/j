import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateAkshavedamsaResearch, AKSHAVEDAMSA_SEGMENT_DEGREES } from "./varga-akshavedamsa.research";

test("D45 uses modality-specific starting signs", () => {
  assert.deepEqual([1,2,3,4,5,6,7,8,9,10,11,12].map(sign => {
    const result = calculateAkshavedamsaResearch(sign, 0);
    return [result.modality, result.startingSign];
  }), [
    ["movable",1],["fixed",5],["dual",9],["movable",1],["fixed",5],["dual",9],
    ["movable",1],["fixed",5],["dual",9],["movable",1],["fixed",5],["dual",9],
  ]);
});

test("D45 maps forty-five equal portions sequentially", () => {
  const signs = Array.from({ length: 45 }, (_, i) => calculateAkshavedamsaResearch(1, i * AKSHAVEDAMSA_SEGMENT_DEGREES).akshavedamsaSign);
  assert.deepEqual(signs, Array.from({ length: 45 }, (_, i) => (i % 12) + 1));
});

test("D45 boundaries and within-segment degrees are stable", () => {
  const boundary = AKSHAVEDAMSA_SEGMENT_DEGREES;
  assert.equal(calculateAkshavedamsaResearch(1, boundary - 1e-8).segment, 1);
  assert.equal(calculateAkshavedamsaResearch(1, boundary).segment, 2);
  assert.equal(calculateAkshavedamsaResearch(1, 30 - 1e-8).segment, 45);
  assert.ok(Math.abs(calculateAkshavedamsaResearch(1, boundary / 2).akshavedamsaDegree - 15) < 1e-8);
});

test("D45 rejects invalid inputs", () => {
  assert.throws(() => calculateAkshavedamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateAkshavedamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateAkshavedamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateAkshavedamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateAkshavedamsaResearch(1, Number.NaN), /half-open interval/);
});
