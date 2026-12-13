import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateDrekkanaBalaResearch, toSthanaDrekkanaSubcomponentValue, type DrekkanaBalaConvention } from "./shadbala-drekkana.research";

const convention: DrekkanaBalaConvention = {
  conventionId: "fixture-drekkana-v1",
  sourceReferenceIds: ["fixture:drekkana"],
  scores: {
    sun: [10, 20, 30],
    moon: [11, 21, 31],
    mars: [12, 22, 32],
    mercury: [13, 23, 33],
    jupiter: [14, 24, 34],
    venus: [15, 25, 35],
    saturn: [16, 26, 36],
  },
};

test("maps the half-open 10-degree segments and applies the supplied score", () => {
  const first = calculateDrekkanaBalaResearch({
    planet: "sun", longitudeWithinSignDegrees: 0, convention,
  });
  const second = calculateDrekkanaBalaResearch({
    planet: "sun", longitudeWithinSignDegrees: 10, convention,
  });
  const third = calculateDrekkanaBalaResearch({
    planet: "sun", longitudeWithinSignDegrees: 29.999999, convention,
  });

  assert.equal(first.drekkanaNumber, 1);
  assert.equal(first.virupas, 10);
  assert.equal(second.drekkanaNumber, 2);
  assert.equal(second.virupas, 20);
  assert.equal(third.drekkanaNumber, 3);
  assert.equal(third.virupas, 30);
  assert.equal(first.releaseStatus, "research_only");
  assert.deepEqual(first.sourceReferenceIds, ["fixture:drekkana"]);
});

test("rejects unsupported planets and invalid longitude boundaries", () => {
  assert.throws(() => calculateDrekkanaBalaResearch({
    planet: "rahu" as any, longitudeWithinSignDegrees: 5, convention,
  }), /supported classical Shadbala planet/);
  for (const longitude of [-0.001, 30, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => calculateDrekkanaBalaResearch({
      planet: "sun", longitudeWithinSignDegrees: longitude, convention,
    }), /half-open interval/);
  }
});

test("requires a complete, finite, bounded score table and convention identity", () => {
  assert.throws(() => calculateDrekkanaBalaResearch({
    planet: "sun", longitudeWithinSignDegrees: 5,
    convention: { ...convention, scores: { ...convention.scores, moon: [1, 2] as any } },
  }), /exactly three finite non-negative scores/);
  assert.throws(() => calculateDrekkanaBalaResearch({
    planet: "sun", longitudeWithinSignDegrees: 5,
    convention: { ...convention, scores: { ...convention.scores, venus: [1, Number.NaN, 3] } },
  }), /exactly three finite non-negative scores/);
  assert.throws(() => calculateDrekkanaBalaResearch({
    planet: "sun", longitudeWithinSignDegrees: 5,
    convention: { ...convention, conventionId: " " },
  }), /conventionId/);
});

test("keeps missing source provenance explicit rather than claiming approval", () => {
  const result = calculateDrekkanaBalaResearch({
    planet: "saturn", longitudeWithinSignDegrees: 20,
    convention: { ...convention, sourceReferenceIds: [] },
  });
  assert.ok(result.warnings.some((warning: string) => warning.includes("No source reference")));
});


test("adapts the exact score and provenance into the Sthana Bala contract", () => {
  const result = calculateDrekkanaBalaResearch({
    planet: "mars", longitudeWithinSignDegrees: 12, convention,
  });
  const value = toSthanaDrekkanaSubcomponentValue(result);
  assert.equal(value.virupas, result.virupas);
  assert.equal(value.algorithmId, result.algorithm);
  assert.deepEqual(value.sourceReferenceIds, ["fixture:drekkana"]);
  assert.ok(value.warnings?.some((warning: string) => warning.includes("not practitioner-certified")));
  assert.throws(() => toSthanaDrekkanaSubcomponentValue(null as any), /valid research-only Drekkana Bala result/);
});


test("leaves component-specific maxima to the selected scoring convention", () => {
  const result = calculateDrekkanaBalaResearch({
    planet: "sun",
    longitudeWithinSignDegrees: 25,
    convention: { ...convention, scores: { ...convention.scores, sun: [10, 20, 75] } },
  });
  assert.equal(result.virupas, 75);
  assert.throws(() => calculateDrekkanaBalaResearch({
    planet: "sun",
    longitudeWithinSignDegrees: 25,
    convention: { ...convention, scores: { ...convention.scores, sun: [10, 20, -1] } },
  }), /finite non-negative scores/);
});


test("rejects missing, extra and duplicate Drekkana convention keys", () => {
  assert.throws(() => calculateDrekkanaBalaResearch({
    planet: "sun",
    longitudeWithinSignDegrees: 5,
    convention: { ...convention, scores: { ...convention.scores, ketu: [1, 2, 3] } as any },
  }), /exactly the seven supported/);
  const { saturn: _saturn, ...withoutSaturn } = convention.scores;
  assert.throws(() => calculateDrekkanaBalaResearch({
    planet: "sun",
    longitudeWithinSignDegrees: 5,
    convention: { ...convention, scores: withoutSaturn as any },
  }), /exactly the seven supported/);
  assert.throws(() => calculateDrekkanaBalaResearch({
    planet: "sun",
    longitudeWithinSignDegrees: 5,
    convention: { ...convention, sourceReferenceIds: ["fixture:drekkana", "fixture:drekkana"] },
  }), /duplicate IDs/);
});
