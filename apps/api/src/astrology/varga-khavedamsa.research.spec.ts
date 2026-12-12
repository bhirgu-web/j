import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateKhavedamsaResearch, KHAVEDAMSA_SEGMENT_DEGREES } from "./varga-khavedamsa.research";

test("D40 starts odd signs from Aries and even signs from Libra", () => {
  for (let sign = 1; sign <= 12; sign++) {
    const result = calculateKhavedamsaResearch(sign, 0);
    assert.equal(result.startingSign, sign % 2 === 1 ? 1 : 7);
    assert.equal(result.khavedamsaSign, result.startingSign);
  }
});

test("D40 maps forty equal portions sequentially", () => {
  const signs = Array.from({ length: 40 }, (_, i) => calculateKhavedamsaResearch(1, i * KHAVEDAMSA_SEGMENT_DEGREES).khavedamsaSign);
  assert.deepEqual(signs, Array.from({ length: 40 }, (_, i) => (i % 12) + 1));
});

test("D40 boundaries and within-segment degrees are stable", () => {
  const boundary = KHAVEDAMSA_SEGMENT_DEGREES;
  assert.equal(calculateKhavedamsaResearch(1, boundary - 1e-8).segment, 1);
  assert.equal(calculateKhavedamsaResearch(1, boundary).segment, 2);
  assert.equal(calculateKhavedamsaResearch(1, 30 - 1e-8).segment, 40);
  assert.ok(Math.abs(calculateKhavedamsaResearch(1, boundary / 2).khavedamsaDegree - 15) < 1e-8);
});

test("D40 rejects invalid inputs", () => {
  assert.throws(() => calculateKhavedamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateKhavedamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateKhavedamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateKhavedamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateKhavedamsaResearch(1, Number.NaN), /half-open interval/);
});
