import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateSaptamsaResearch, SAPTAMSA_SEGMENT_DEGREES } from "./varga-saptamsa.research";

test("counts D7 from the same sign for odd Rashis and seventh sign for even Rashis", () => {
  const odd = Array.from({ length: 7 }, (_, i) => calculateSaptamsaResearch(1, i * SAPTAMSA_SEGMENT_DEGREES));
  const even = Array.from({ length: 7 }, (_, i) => calculateSaptamsaResearch(2, i * SAPTAMSA_SEGMENT_DEGREES));
  assert.deepEqual(odd.map((x) => x.saptamsaSign), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(even.map((x) => x.saptamsaSign), [8, 9, 10, 11, 12, 1, 2]);
  assert.equal(odd[0].startingSign, 1);
  assert.equal(even[0].startingSign, 8);
});

test("handles segment boundaries and maps within-segment degree", () => {
  assert.equal(calculateSaptamsaResearch(3, SAPTAMSA_SEGMENT_DEGREES - 1e-8).segment, 1);
  assert.equal(calculateSaptamsaResearch(3, SAPTAMSA_SEGMENT_DEGREES).segment, 2);
  assert.equal(calculateSaptamsaResearch(3, 30 - 1e-8).segment, 7);
  assert.ok(Math.abs(calculateSaptamsaResearch(3, 15).saptamsaDegree - ((15 - 3 * SAPTAMSA_SEGMENT_DEGREES) * 7)) < 1e-10);
});

test("rejects invalid signs and degrees", () => {
  assert.throws(() => calculateSaptamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateSaptamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateSaptamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateSaptamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateSaptamsaResearch(1, Number.NaN), /half-open interval/);
});


test("does not move a value just below a D7 boundary into the next segment", () => {
  const justBelow = SAPTAMSA_SEGMENT_DEGREES - 1e-11;
  assert.equal(calculateSaptamsaResearch(3, justBelow).segment, 1);
});
