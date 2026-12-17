import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateNavamsaCoordinate, NAVAMSA_ALGORITHM } from "./navamsa";

const SEGMENT = 30 / 9;

test("Navamsa algorithm is explicitly versioned", () => {
  assert.equal(NAVAMSA_ALGORITHM, "parashari-navamsa-ninefold-sign-start-v1");
});

test("known movable, fixed and dual sign starts follow the Parashari sequence", () => {
  // Aries (movable) starts Aries; Taurus (fixed) starts Capricorn;
  // Gemini (dual) starts Libra; Cancer (movable) starts Cancer.
  assert.equal(calculateNavamsaCoordinate(0).navamsaSignIndex, 0);
  assert.equal(calculateNavamsaCoordinate(30).navamsaSignIndex, 9);
  assert.equal(calculateNavamsaCoordinate(60).navamsaSignIndex, 6);
  assert.equal(calculateNavamsaCoordinate(90).navamsaSignIndex, 3);
  // The ninth part returns to the sign immediately preceding the next sign.
  assert.equal(calculateNavamsaCoordinate(SEGMENT * 8).navamsaSignIndex, 8);
});

test("all 108 Navamsa divisions have correct exact, before and after boundaries", () => {
  for (let sign = 0; sign < 12; sign++) {
    const modality = sign % 3;
    const start = modality === 0 ? sign : modality === 1 ? (sign + 8) % 12 : (sign + 4) % 12;
    for (let part = 0; part < 9; part++) {
      const boundary = sign * 30 + part * SEGMENT;
      const exact = calculateNavamsaCoordinate(boundary);
      assert.equal(exact.rashiSignIndex, sign);
      assert.equal(exact.navamsaPart, part + 1);
      assert.equal(exact.navamsaSignIndex, (start + part) % 12);
      if (part > 0) {
        const before = calculateNavamsaCoordinate(boundary - 1e-8);
        assert.equal(before.navamsaPart, part);
        assert.equal(before.navamsaSignIndex, (start + part - 1) % 12);
      }
      const after = calculateNavamsaCoordinate(boundary + 1e-8);
      assert.equal(after.navamsaPart, part + 1);
      assert.equal(after.navamsaSignIndex, (start + part) % 12);
    }
  }
  assert.equal(calculateNavamsaCoordinate(360).navamsaSignIndex, 0);
  assert.equal(calculateNavamsaCoordinate(-1e-8).rashiSignIndex, 11);
});

test("Navamsa degree within sign remains normalized", () => {
  for (let longitude = 0; longitude < 360; longitude += 0.137) {
    const result = calculateNavamsaCoordinate(longitude);
    assert.ok(result.degreesInNavamsaSign >= -1e-9);
    assert.ok(result.degreesInNavamsaSign < 30 + 1e-9);
    assert.ok(result.navamsaSignIndex >= 0 && result.navamsaSignIndex < 12);
  }
});

test("Navamsa rejects non-finite longitudes", () => {
  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.throws(() => calculateNavamsaCoordinate(value), /finite/);
  }
});

test("independent twelve-Rashi Navamsa first and ninth division golden table", () => {
  // Sign indices: Aries=0 through Pisces=11. Expected D9 starts are fixed
  // from the classical movable/fixed/dual sign-start rule, not derived by
  // calling the implementation under test.
  const firstDivisionStarts = [0, 9, 6, 3, 0, 9, 6, 3, 0, 9, 6, 3];
  const ninthDivisionStarts = [8, 5, 2, 11, 8, 5, 2, 11, 8, 5, 2, 11];
  for (let rashi = 0; rashi < 12; rashi++) {
    const rashiStart = rashi * 30;
    const first = calculateNavamsaCoordinate(rashiStart + SEGMENT / 2);
    assert.equal(first.navamsaPart, 1, `Rashi ${rashi}: first D9 part`);
    assert.equal(first.navamsaSignIndex, firstDivisionStarts[rashi], `Rashi ${rashi}: first D9 sign`);
    assert.ok(Math.abs(first.degreesInNavamsaSign - 15) < 1e-9, `Rashi ${rashi}: first D9 midpoint`);

    const ninth = calculateNavamsaCoordinate(rashiStart + 8 * SEGMENT + SEGMENT / 2);
    assert.equal(ninth.navamsaPart, 9, `Rashi ${rashi}: ninth D9 part`);
    assert.equal(ninth.navamsaSignIndex, ninthDivisionStarts[rashi], `Rashi ${rashi}: ninth D9 sign`);
    assert.ok(Math.abs(ninth.degreesInNavamsaSign - 15) < 1e-9, `Rashi ${rashi}: ninth D9 midpoint`);
  }
});

test("Navamsa uses half-open 3 degree 20 minute intervals at every internal boundary", () => {
  for (let rashi = 0; rashi < 12; rashi++) {
    for (let boundaryIndex = 1; boundaryIndex < 9; boundaryIndex++) {
      const boundary = rashi * 30 + boundaryIndex * SEGMENT;
      const exact = calculateNavamsaCoordinate(boundary);
      const justBefore = calculateNavamsaCoordinate(boundary - 1e-7);
      assert.equal(exact.navamsaPart, boundaryIndex + 1);
      assert.equal(justBefore.navamsaPart, boundaryIndex);
      assert.ok(Math.abs(exact.degreesInNavamsaSign) < 1e-9);
      assert.ok(justBefore.degreesInNavamsaSign > 29.99999);
    }
  }
});
