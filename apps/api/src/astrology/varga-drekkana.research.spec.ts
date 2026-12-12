import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateDrekkanaResearch } from "./varga-drekkana.research";

test("maps first, second and third decanates to same, fifth and ninth signs", () => {
  const first = calculateDrekkanaResearch(1, 0);
  const second = calculateDrekkanaResearch(1, 10);
  const third = calculateDrekkanaResearch(1, 20);
  assert.equal(first.drekkanaSign, 1);
  assert.equal(second.drekkanaSign, 5);
  assert.equal(third.drekkanaSign, 9);
  assert.equal(first.segment, 1);
  assert.equal(second.segment, 2);
  assert.equal(third.segment, 3);
  assert.equal(second.drekkanaDegree, 0);
  assert.equal(calculateDrekkanaResearch(12, 29.999).drekkanaSign, 8);
});

test("handles exact boundaries and preserves within-Drekkana degrees", () => {
  assert.equal(calculateDrekkanaResearch(3, 9.999999).segment, 1);
  assert.equal(calculateDrekkanaResearch(3, 10).segment, 2);
  assert.equal(calculateDrekkanaResearch(3, 20).segment, 3);
  assert.equal(calculateDrekkanaResearch(3, 25).drekkanaDegree, 15);
});

test("rejects invalid signs and degrees", () => {
  assert.throws(() => calculateDrekkanaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateDrekkanaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateDrekkanaResearch(1, -0.1), /half-open interval/);
  assert.throws(() => calculateDrekkanaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateDrekkanaResearch(1, Number.NaN), /half-open interval/);
});
