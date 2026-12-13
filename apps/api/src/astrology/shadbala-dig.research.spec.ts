import assert from "node:assert/strict";
import test from "node:test";
import { calculateDigBalaResearch, toShadbalaDigComponentValue } from "./shadbala-dig.research";

const points = {
  strongestPointLongitudeDegrees: 0,
  weakestPointLongitudeDegrees: 180,
};

test("Dig Bala is 60 Virupas at the strongest point", () => {
  const result = calculateDigBalaResearch({
    planet: "jupiter",
    planetLongitudeDegrees: 0,
    ...points,
  });
  assert.equal(result.virupas, 60);
  assert.equal(result.rupas, 1);
  assert.equal(result.component, "dig");
});

test("Dig Bala is zero at the weakest point", () => {
  const result = calculateDigBalaResearch({
    planet: "saturn",
    planetLongitudeDegrees: 180,
    ...points,
  });
  assert.equal(result.virupas, 0);
});

test("Dig Bala is 30 Virupas at either perpendicular position", () => {
  for (const longitude of [90, 270]) {
    const result = calculateDigBalaResearch({
      planet: "mars",
      planetLongitudeDegrees: longitude,
      ...points,
    });
    assert.equal(result.virupas, 30);
  }
});

test("angular wraparound is handled", () => {
  const result = calculateDigBalaResearch({
    planet: "sun",
    planetLongitudeDegrees: 359,
    strongestPointLongitudeDegrees: 1,
    weakestPointLongitudeDegrees: 181,
  });
  assert.ok(result.virupas > 59.3 && result.virupas <= 60);
});

test("rejects non-antipodal direction points", () => {
  assert.throws(() => calculateDigBalaResearch({
    planet: "moon",
    planetLongitudeDegrees: 10,
    strongestPointLongitudeDegrees: 0,
    weakestPointLongitudeDegrees: 170,
  }), /antipodal/);
});

test("rejects invalid longitude and unknown planet", () => {
  assert.throws(() => calculateDigBalaResearch({
    planet: "rahu" as never,
    planetLongitudeDegrees: 10,
    ...points,
  }), /classical Shadbala planet/);
  assert.throws(() => calculateDigBalaResearch({
    planet: "moon",
    planetLongitudeDegrees: 360,
    ...points,
  }), /longitude/);
});

test("records provenance warnings without inventing source references", () => {
  const result = calculateDigBalaResearch({
    planet: "venus",
    planetLongitudeDegrees: 0,
    ...points,
  });
  assert.deepEqual(result.sourceReferenceIds, []);
  assert.equal(result.componentValue.algorithmId, result.algorithm);
  assert.ok(result.warnings.some((warning) => warning.includes("house-point convention")));
});


test("adapts Dig Bala into the Shadbala component contract", () => {
  const result = calculateDigBalaResearch({
    planet: "jupiter", planetLongitudeDegrees: 0, ...points,
    sourceReferenceIds: ["fixture:dig"],
  });
  const adapted = toShadbalaDigComponentValue(result);
  assert.equal(adapted.virupas, result.virupas);
  assert.equal(adapted.algorithmId, result.algorithm);
  assert.deepEqual(adapted.sourceReferenceIds, ["fixture:dig"]);
  assert.ok(adapted.warnings?.some((warning: string) => warning.includes("practitioner validation")));
  assert.throws(() => toShadbalaDigComponentValue(null as any), /valid research-only Dig Bala/);
});

test("rejects duplicate and oversized Dig Bala source references", () => {
  assert.throws(() => calculateDigBalaResearch({
    planet: "sun", planetLongitudeDegrees: 0, ...points,
    sourceReferenceIds: ["src:a", "src:a"],
  }), /must not contain duplicates/);
  assert.throws(() => calculateDigBalaResearch({
    planet: "sun", planetLongitudeDegrees: 0, ...points,
    sourceReferenceIds: ["x".repeat(161)],
  }), /bounded strings/);
});