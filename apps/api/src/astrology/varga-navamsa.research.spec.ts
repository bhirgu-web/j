import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateNavamsaResearch, NAVAMSA_SEGMENT_DEGREES } from "./varga-navamsa.research";

test("uses movable, fixed and dual sign starting rules", () => {
  assert.equal(calculateNavamsaResearch(1, 0).navamsaSign, 1); // Aries -> Aries
  assert.equal(calculateNavamsaResearch(2, 0).navamsaSign, 10); // Taurus -> Capricorn
  assert.equal(calculateNavamsaResearch(3, 0).navamsaSign, 7); // Gemini -> Libra
  assert.equal(calculateNavamsaResearch(4, 0).navamsaSign, 4); // Cancer -> Cancer
  assert.equal(calculateNavamsaResearch(5, 0).navamsaSign, 1); // Leo -> Aries
  assert.equal(calculateNavamsaResearch(6, 0).navamsaSign, 10); // Virgo -> Capricorn
});

test("advances Navamsa sign at exact segment boundaries", () => {
  const before = calculateNavamsaResearch(1, NAVAMSA_SEGMENT_DEGREES - 0.000001);
  const at = calculateNavamsaResearch(1, NAVAMSA_SEGMENT_DEGREES);
  assert.equal(before.navamsaSign, 1);
  assert.equal(at.navamsaSign, 2);
  assert.equal(at.segmentIndex, 1);
  assert.equal(at.navamsaDegree, 0);
});

test("returns explicit research-only provenance and validates inputs", () => {
  const result = calculateNavamsaResearch(2, 10);
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.convention, "movable-self_fixed-ninth_dual-fifth");
  assert.throws(() => calculateNavamsaResearch(0, 1), /1 to 12/);
  assert.throws(() => calculateNavamsaResearch(1, 30), /\[0, 30\)/);
  assert.throws(() => calculateNavamsaResearch(1, Number.NaN), /\[0, 30\)/);
});


test("covers all nine Navamsa segment boundaries and the final in-sign edge", () => {
  for (let boundary = 0; boundary < 9; boundary += 1) {
    const exact = calculateNavamsaResearch(1, boundary * NAVAMSA_SEGMENT_DEGREES);
    assert.equal(exact.segmentIndex, boundary);
    assert.equal(exact.navamsaSign, (boundary % 12) + 1);
    assert.equal(exact.navamsaDegree, 0);
    if (boundary > 0) {
      const justBefore = calculateNavamsaResearch(
        1, boundary * NAVAMSA_SEGMENT_DEGREES - 1e-8,
      );
      assert.equal(justBefore.segmentIndex, boundary - 1);
      assert.ok(justBefore.navamsaDegree < 30);
    }
  }
  const final = calculateNavamsaResearch(12, 30 - 1e-10);
  assert.equal(final.segmentIndex, 8);
  assert.ok(final.navamsaDegree >= 0 && final.navamsaDegree < 30);
});


test("maps the first Navamsa of every sign using its modality start rule", () => {
  for (let sign = 1; sign <= 12; sign += 1) {
    const modality = (sign - 1) % 3;
    const expectedStart = modality === 0
      ? sign
      : modality === 1
        ? ((sign - 1 + 8) % 12) + 1
        : ((sign - 1 + 4) % 12) + 1;
    const result = calculateNavamsaResearch(sign, 0);
    assert.equal(result.navamsaSign, expectedStart, `sign ${sign}`);
    assert.equal(result.segmentIndex, 0);
    assert.equal(result.navamsaDegree, 0);
  }
});
