import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateChaturthamsaResearch } from "./varga-chaturthamsa.research";

test("maps four equal quarters to the same, fourth, seventh and tenth signs", () => {
  const results = [0, 7.5, 15, 22.5].map((degree) => calculateChaturthamsaResearch(1, degree));
  assert.deepEqual(results.map((item) => item.chaturthamsaSign), [1, 4, 7, 10]);
  assert.deepEqual(results.map((item) => item.segment), [1, 2, 3, 4]);
  assert.equal(calculateChaturthamsaResearch(12, 29.999).chaturthamsaSign, 9);
});

test("handles exact quarter boundaries and rescales within-segment degrees", () => {
  assert.equal(calculateChaturthamsaResearch(3, 7.499999).segment, 1);
  assert.equal(calculateChaturthamsaResearch(3, 7.5).segment, 2);
  assert.equal(calculateChaturthamsaResearch(3, 15).segment, 3);
  assert.equal(calculateChaturthamsaResearch(3, 22.5).segment, 4);
  assert.equal(calculateChaturthamsaResearch(3, 25).chaturthamsaDegree, 10);
});

test("rejects invalid signs and degrees", () => {
  assert.throws(() => calculateChaturthamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateChaturthamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateChaturthamsaResearch(1, -0.1), /half-open interval/);
  assert.throws(() => calculateChaturthamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateChaturthamsaResearch(1, Number.NaN), /half-open interval/);
});
