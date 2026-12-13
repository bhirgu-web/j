import assert from "node:assert/strict";
import test from "node:test";
import { calculateSaptamsaResearch, SAPTAMSA_SEGMENT_DEGREES } from "./varga-saptamsa.research";
import { calculateDasamsaResearch, DASAMSA_SEGMENT_DEGREES } from "./varga-dasamsa.research";
import { calculateDwadasamsaResearch, DWADASAMSA_SEGMENT_DEGREES } from "./varga-dwadasamsa.research";
import { calculateShodasamsaResearch, SHODASAMSA_SEGMENT_DEGREES } from "./varga-shodasamsa.research";
import { calculateVimsamsaResearch, VIMSAMSA_SEGMENT_DEGREES } from "./varga-vimsamsa.research";
import { calculateChaturvimsamsaResearch, CHATURVIMSAMSA_SEGMENT_DEGREES } from "./varga-chaturvimsamsa.research";
import { calculateBhamsaResearch, BHAMSA_SEGMENT_DEGREES } from "./varga-bhamsa.research";
import { calculateKhavedamsaResearch, KHAVEDAMSA_SEGMENT_DEGREES } from "./varga-khavedamsa.research";
import { calculateAkshavedamsaResearch, AKSHAVEDAMSA_SEGMENT_DEGREES } from "./varga-akshavedamsa.research";
import { calculateShashtiamsaResearch, SHASHTIAMSA_SEGMENT_DEGREES } from "./varga-shashtiamsa.research";

const cases = [
  ["D7", SAPTAMSA_SEGMENT_DEGREES, calculateSaptamsaResearch, "segment"],
  ["D10", DASAMSA_SEGMENT_DEGREES, calculateDasamsaResearch, "segment"],
  ["D12", DWADASAMSA_SEGMENT_DEGREES, calculateDwadasamsaResearch, "segment"],
  ["D16", SHODASAMSA_SEGMENT_DEGREES, calculateShodasamsaResearch, "segment"],
  ["D20", VIMSAMSA_SEGMENT_DEGREES, calculateVimsamsaResearch, "segment"],
  ["D24", CHATURVIMSAMSA_SEGMENT_DEGREES, calculateChaturvimsamsaResearch, "segment"],
  ["D27", BHAMSA_SEGMENT_DEGREES, calculateBhamsaResearch, "segment"],
  ["D40", KHAVEDAMSA_SEGMENT_DEGREES, calculateKhavedamsaResearch, "segment"],
  ["D45", AKSHAVEDAMSA_SEGMENT_DEGREES, calculateAkshavedamsaResearch, "segment"],
  ["D60", SHASHTIAMSA_SEGMENT_DEGREES, calculateShashtiamsaResearch, "segment"],
] as const;


test("D45 floating-point generated exact boundaries remain on the new segment", () => {
  for (let i = 1; i < 45; i += 1) {
    const degree = i * AKSHAVEDAMSA_SEGMENT_DEGREES;
    const exact = calculateAkshavedamsaResearch(1, degree);
    assert.equal(exact.segment, i + 1, "D45 boundary " + i);
    assert.equal(exact.akshavedamsaDegree, 0, "D45 boundary degree " + i);
    const before = calculateAkshavedamsaResearch(1, degree - 1e-11);
    assert.equal(before.segment, i, "D45 immediately before boundary " + i);
    assert.ok(before.akshavedamsaDegree > 0 && before.akshavedamsaDegree < 30);
  }
});

test("divisional charts preserve half-open segment boundaries without epsilon promotion", () => {
  for (const [name, width, calculate] of cases) {
    const justBelow = width - 1e-11;
    assert.equal(calculate(3, justBelow).segment, 1, name + " just below first boundary");
    assert.equal(calculate(3, width).segment, 2, name + " exact first boundary");
  }
});
