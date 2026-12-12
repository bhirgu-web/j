import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateNavamsaResearch, NAVAMSA_SEGMENT_DEGREES } from "./varga-navamsa.research";

test("uses movable, fixed and dual sign starting rules", () => {
  assert.equal(calculateNavamsaResearch(1, 0).navamsaSign, 1); // Aries -> Aries
  assert.equal(calculateNavamsaResearch(2, 0).navamsaSign, 10); // Taurus -> Capricorn
  assert.equal(calculateNavamsaResearch(3, 0).navamsaSign, 7); // Gemini -> Libra
  assert.equal(calculateNavamsaResearch(4, 0).navamsaSign, 4); // Cancer -> Cancer
  assert.equal(calculateNavamsaResearch(5, 0).navamsaSign, 1); // Leo -> Aries
  assert.equal(calculateNavamsaResearch(6, 0).navamsaSign, 9); // Virgo -> Sagittarius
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
