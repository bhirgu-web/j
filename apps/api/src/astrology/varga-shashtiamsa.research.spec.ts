import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateShashtiamsaResearch } from "./varga-shashtiamsa.research";

test("D60 returns both documented sign conventions without silently choosing", () => {
  const result = calculateShashtiamsaResearch(4, 13.25);
  assert.equal(result.segment, 27);
  assert.equal(result.bphsLiteralAriesSign, 3);
  assert.equal(result.natalSignCountSign, 6);
  assert.equal(result.conventionDisagreement, true);
  assert.match(result.birthTimeSensitivityWarning, /birth-time sensitive/);
});

test("D60 applies reverse Shashtiamsa name ordinal in even signs", () => {
  assert.equal(calculateShashtiamsaResearch(1, 0).oddSignNameOrdinal, 1);
  assert.equal(calculateShashtiamsaResearch(2, 0).evenSignNameOrdinal, 60);
  assert.equal(calculateShashtiamsaResearch(2, 29.5).evenSignNameOrdinal, 1);
});

test("D60 half-degree boundaries are stable", () => {
  assert.equal(calculateShashtiamsaResearch(1, 0.5 - 1e-9).segment, 1);
  assert.equal(calculateShashtiamsaResearch(1, 0.5).segment, 2);
  assert.equal(calculateShashtiamsaResearch(1, 29.5).segment, 60);
  assert.ok(Math.abs(calculateShashtiamsaResearch(1, 0.25).segmentDegree - 15) < 1e-8);
});

test("D60 rejects invalid signs and degrees", () => {
  assert.throws(() => calculateShashtiamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateShashtiamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateShashtiamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateShashtiamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateShashtiamsaResearch(1, Number.NaN), /half-open interval/);
});
