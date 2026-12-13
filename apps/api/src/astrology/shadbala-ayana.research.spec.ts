import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  calculateAyanaBalaResearch,
  toKalaBalaAyanaComponent,
  type AyanaBalaConvention,
} from "./shadbala-ayana.research";

const convention: AyanaBalaConvention = {
  conventionId: "fixture-ayana-linear-v1",
  sourceReferenceIds: ["fixture:ayana"],
  formulas: {
    sun: { offsetVirupas: 30, virupasPerDeclinationDegree: 1 },
    moon: { offsetVirupas: 30, virupasPerDeclinationDegree: -1 },
    mars: { offsetVirupas: 20, virupasPerDeclinationDegree: 0.5 },
    mercury: { offsetVirupas: 20, virupasPerDeclinationDegree: -0.5 },
    jupiter: { offsetVirupas: 25, virupasPerDeclinationDegree: 0.25 },
    venus: { offsetVirupas: 25, virupasPerDeclinationDegree: -0.25 },
    saturn: { offsetVirupas: 15, virupasPerDeclinationDegree: 0.1 },
  },
};

test("applies the selected planet's versioned linear formula", () => {
  const sun = calculateAyanaBalaResearch({
    planet: "sun", declinationDegrees: 12, convention,
  });
  const moon = calculateAyanaBalaResearch({
    planet: "moon", declinationDegrees: 12, convention,
  });
  assert.equal(sun.virupas, 42);
  assert.equal(moon.virupas, 18);
  assert.equal(sun.releaseStatus, "research_only");
  assert.deepEqual(sun.sourceReferenceIds, ["fixture:ayana"]);
  const adapted = toKalaBalaAyanaComponent(sun);
  assert.equal(adapted.component, "ayana");
  assert.equal(adapted.virupas, 42);
  assert.equal(adapted.algorithmId, sun.algorithm);
});

test("rejects invalid planet, declination, formula coefficients and negative result", () => {
  assert.throws(() => calculateAyanaBalaResearch({
    planet: "rahu" as any, declinationDegrees: 0, convention,
  }), /supported classical Shadbala planet/);
  for (const declinationDegrees of [-90.001, 90.001, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => calculateAyanaBalaResearch({
      planet: "sun", declinationDegrees, convention,
    }), /within \[-90, 90\]/);
  }
  assert.throws(() => calculateAyanaBalaResearch({
    planet: "sun", declinationDegrees: 0,
    convention: { ...convention, formulas: { ...convention.formulas, saturn: { offsetVirupas: 1, virupasPerDeclinationDegree: Number.NaN } } },
  }), /finite Ayana formula coefficients/);
  assert.throws(() => calculateAyanaBalaResearch({
    planet: "moon", declinationDegrees: 90, convention,
  }), /negative Virupa/);
  assert.throws(() => calculateAyanaBalaResearch({
    planet: "sun", declinationDegrees: 0,
    convention: { ...convention, conventionId: " " },
  }), /conventionId/);
  assert.throws(() => toKalaBalaAyanaComponent(null as any), /valid research-only Ayana/);
});

test("does not imply source approval when the convention has no references", () => {
  const result = calculateAyanaBalaResearch({
    planet: "saturn", declinationDegrees: 0,
    convention: { ...convention, sourceReferenceIds: [] },
  });
  assert.ok(result.warnings.some((warning: string) => warning.includes("No source reference")));
  assert.deepEqual(toKalaBalaAyanaComponent(result).sourceReferenceIds, []);
});
