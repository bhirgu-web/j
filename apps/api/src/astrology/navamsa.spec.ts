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
