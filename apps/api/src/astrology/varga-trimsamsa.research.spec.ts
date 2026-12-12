import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateTrimsamsaResearch } from "./varga-trimsamsa.research";

test("D30 odd signs use the five unequal Mars-Saturn-Jupiter-Mercury-Venus intervals", () => {
  const cases = [
    [0,1,"Mars"], [5,11,"Saturn"], [10,9,"Jupiter"], [18,3,"Mercury"], [25,7,"Venus"],
  ] as const;
  for (const [degree, sign, lord] of cases) {
    const result = calculateTrimsamsaResearch(1, degree);
    assert.equal(result.trimsamsaSign, sign);
    assert.equal(result.lord, lord);
  }
});

test("D30 even signs use the five unequal Venus-Mercury-Jupiter-Saturn-Mars intervals", () => {
  const cases = [
    [0,2,"Venus"], [5,6,"Mercury"], [12,12,"Jupiter"], [20,10,"Saturn"], [25,8,"Mars"],
  ] as const;
  for (const [degree, sign, lord] of cases) {
    const result = calculateTrimsamsaResearch(2, degree);
    assert.equal(result.trimsamsaSign, sign);
    assert.equal(result.lord, lord);
  }
});

test("D30 uses half-open boundaries and scales each unequal segment to 30 degrees", () => {
  assert.equal(calculateTrimsamsaResearch(1, 5 - 1e-8).segment, 1);
  assert.equal(calculateTrimsamsaResearch(1, 5).segment, 2);
  assert.equal(calculateTrimsamsaResearch(2, 12).segment, 3);
  assert.equal(calculateTrimsamsaResearch(1, 30 - 1e-8).segment, 5);
  assert.ok(Math.abs(calculateTrimsamsaResearch(1, 2.5).trimsamsaDegree - 15) < 1e-8);
  assert.ok(Math.abs(calculateTrimsamsaResearch(1, 7.5).trimsamsaDegree - 15) < 1e-8);
});

test("D30 rejects invalid signs and degrees", () => {
  assert.throws(() => calculateTrimsamsaResearch(0, 1), /Rashi sign/);
  assert.throws(() => calculateTrimsamsaResearch(13, 1), /Rashi sign/);
  assert.throws(() => calculateTrimsamsaResearch(1, -1), /half-open interval/);
  assert.throws(() => calculateTrimsamsaResearch(1, 30), /half-open interval/);
  assert.throws(() => calculateTrimsamsaResearch(1, Number.NaN), /half-open interval/);
});
