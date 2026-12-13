import assert from "node:assert/strict";
import test from "node:test";
import { calculateUchchaBalaResearch } from "./shadbala-uccha.research";
import { toSthanaUcchaSubcomponentValue } from "./shadbala-uccha.research";

const base = {
  planet: "sun" as const,
  exaltationLongitudeDegrees: 10,
  conventionId: "test-exaltation-profile-v1",
};

test("Uccha Bala is maximum at the supplied exaltation longitude", () => {
  const result = calculateUchchaBalaResearch({
    ...base,
    planetLongitudeDegrees: 10,
  });
  assert.equal(result.virupas, 60);
  assert.equal(result.rupas, 1);
  assert.equal(result.subcomponent, "sthana_uccha");
});

test("Uccha Bala is zero at the opposite debilitation point", () => {
  const result = calculateUchchaBalaResearch({
    ...base,
    planetLongitudeDegrees: 190,
  });
  assert.equal(result.virupas, 0);
});

test("Uccha Bala changes linearly with angular distance", () => {
  const result = calculateUchchaBalaResearch({
    ...base,
    planetLongitudeDegrees: 100,
  });
  assert.equal(result.virupas, 30);
});

test("angular wraparound uses the shortest separation", () => {
  const result = calculateUchchaBalaResearch({
    ...base,
    exaltationLongitudeDegrees: 359,
    planetLongitudeDegrees: 1,
  });
  assert.ok(result.virupas > 59.3);
});

test("requires explicit convention and validates longitudes", () => {
  assert.throws(() => calculateUchchaBalaResearch({
    ...base,
    conventionId: " ",
    planetLongitudeDegrees: 10,
  }), /conventionId/);
  assert.throws(() => calculateUchchaBalaResearch({
    ...base,
    planetLongitudeDegrees: 360,
  }), /longitude/);
});

test("records missing source provenance rather than inventing references", () => {
  const result = calculateUchchaBalaResearch({
    ...base,
    planetLongitudeDegrees: 10,
  });
  assert.deepEqual(result.sourceReferenceIds, []);
  assert.ok(result.warnings.some((warning) => warning.includes("No source reference")));
});


test("adapts Uccha Bala into the Sthana aggregation contract", () => {
  const result = calculateUchchaBalaResearch({
    ...base, planetLongitudeDegrees: 10, sourceReferenceIds: ["fixture:uccha"],
  });
  const adapted = toSthanaUcchaSubcomponentValue(result);
  assert.equal(adapted.virupas, result.virupas);
  assert.equal(adapted.algorithmId, result.algorithm);
  assert.deepEqual(adapted.sourceReferenceIds, ["fixture:uccha"]);
  assert.ok(adapted.warnings?.some((warning: string) => warning.includes("not practitioner-certified")));
  assert.throws(() => toSthanaUcchaSubcomponentValue(null as any), /valid research-only Uccha/);
});
