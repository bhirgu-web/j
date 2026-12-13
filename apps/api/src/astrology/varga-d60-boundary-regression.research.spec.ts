import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateShashtiamsaResearch } from "./varga-shashtiamsa.research";

test("D60 validates all 59 half-degree transitions immediately before and exactly at boundary", () => {
  for (let boundary = 1; boundary < 60; boundary += 1) {
    const degree = boundary * 0.5;
    const before = calculateShashtiamsaResearch(7, degree - 1e-11);
    const exact = calculateShashtiamsaResearch(7, degree);
    assert.equal(before.segment, boundary, "D60 before boundary " + boundary);
    assert.equal(exact.segment, boundary + 1, "D60 exact boundary " + boundary);
    assert.ok(before.segmentDegree > 0 && before.segmentDegree < 30);
    assert.equal(exact.segmentDegree, 0);
  }
});

test("D60 segment mapping remains bounded for every natal sign", () => {
  for (let sign = 1; sign <= 12; sign += 1) {
    for (let segment = 0; segment < 60; segment += 1) {
      const result = calculateShashtiamsaResearch(sign, segment * 0.5);
      assert.equal(result.segment, segment + 1);
      assert.ok(result.bphsLiteralAriesSign >= 1 && result.bphsLiteralAriesSign <= 12);
      assert.ok(result.natalSignCountSign >= 1 && result.natalSignCountSign <= 12);
    }
  }
});
