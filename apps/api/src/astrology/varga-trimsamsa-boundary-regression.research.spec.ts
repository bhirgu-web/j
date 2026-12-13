import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateTrimsamsaResearch } from "./varga-trimsamsa.research";

test("D30 odd-sign unequal boundaries are half-open at and immediately before every transition", () => {
  const boundaries = [5, 10, 18, 25];
  for (const [index, boundary] of boundaries.entries()) {
    const before = calculateTrimsamsaResearch(1, boundary - 1e-11);
    const exact = calculateTrimsamsaResearch(1, boundary);
    assert.equal(before.segment, index + 1, `odd sign before ${boundary}`);
    assert.equal(exact.segment, index + 2, `odd sign at ${boundary}`);
    assert.ok(before.trimsamsaDegree < 30);
    assert.equal(exact.trimsamsaDegree, 0);
  }
});

test("D30 even-sign unequal boundaries are half-open at and immediately before every transition", () => {
  const boundaries = [5, 12, 20, 25];
  for (const [index, boundary] of boundaries.entries()) {
    const before = calculateTrimsamsaResearch(2, boundary - 1e-11);
    const exact = calculateTrimsamsaResearch(2, boundary);
    assert.equal(before.segment, index + 1, `even sign before ${boundary}`);
    assert.equal(exact.segment, index + 2, `even sign at ${boundary}`);
    assert.ok(before.trimsamsaDegree < 30);
    assert.equal(exact.trimsamsaDegree, 0);
  }
});

test("D30 preserves the final half-open segment up to but excluding 30 degrees", () => {
  for (const sign of [1, 2]) {
    const last = calculateTrimsamsaResearch(sign, 30 - 1e-11);
    assert.equal(last.segment, 5);
    assert.equal(last.segmentEnd, 30);
    assert.ok(last.trimsamsaDegree < 30);
  }
});
