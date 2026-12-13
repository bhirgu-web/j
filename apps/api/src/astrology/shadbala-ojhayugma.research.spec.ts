import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateOjhayugmaBalaResearch, type OjhayugmaBalaConvention } from "./shadbala-ojhayugma.research";
import { toSthanaOjhayugmaSubcomponentValue } from "./shadbala-ojhayugma.research";

const convention: OjhayugmaBalaConvention = {
  conventionId: "fixture-ojhayugma-v1",
  sourceReferenceIds: ["fixture:ojhayugma"],
  planetClasses: {
    sun: "masculine", moon: "feminine", mars: "masculine",
    mercury: "neuter", jupiter: "masculine", venus: "feminine", saturn: "neuter",
  },
  scores: {
    odd: { masculine: 10, feminine: 20, neuter: 30 },
    even: { masculine: 40, feminine: 50, neuter: 60 },
  },
};

test("applies the explicitly supplied planet class and sign parity table", () => {
  const odd = calculateOjhayugmaBalaResearch({ planet: "sun", signNumber: 1, convention });
  const even = calculateOjhayugmaBalaResearch({ planet: "venus", signNumber: 2, convention });
  assert.equal(odd.virupas, 10);
  assert.equal(odd.signParity, "odd");
  assert.equal(even.virupas, 50);
  assert.equal(even.signParity, "even");
  assert.equal(odd.releaseStatus, "research_only");
  assert.deepEqual(odd.sourceReferenceIds, ["fixture:ojhayugma"]);
});

test("rejects missing classifications, incomplete score tables and invalid inputs", () => {
  assert.throws(() => calculateOjhayugmaBalaResearch({ planet: "rahu" as any, signNumber: 1, convention }), /classical Shadbala planet/);
  assert.throws(() => calculateOjhayugmaBalaResearch({ planet: "sun", signNumber: 13, convention }), /signNumber/);
  assert.throws(() => calculateOjhayugmaBalaResearch({
    planet: "sun", signNumber: 1,
    convention: { ...convention, planetClasses: { ...convention.planetClasses, sun: "unknown" as any } },
  }), /classify every supported planet/);
  assert.throws(() => calculateOjhayugmaBalaResearch({
    planet: "sun", signNumber: 1,
    convention: { ...convention, scores: { ...convention.scores, odd: { ...convention.scores.odd, masculine: Number.NaN } } },
  }), /finite and non-negative/);
});

test("keeps missing source provenance explicit rather than claiming approval", () => {
  const result = calculateOjhayugmaBalaResearch({
    planet: "saturn", signNumber: 12,
    convention: { ...convention, sourceReferenceIds: [] },
  });
  assert.ok(result.warnings.some((warning) => warning.includes("No source reference")));
});


test("adapts Ojhayugma Bala into the Sthana aggregation contract", () => {
  const result = calculateOjhayugmaBalaResearch({ planet: "sun", signNumber: 1, convention });
  const adapted = toSthanaOjhayugmaSubcomponentValue(result);
  assert.equal(adapted.virupas, result.virupas);
  assert.equal(adapted.algorithmId, result.algorithm);
  assert.deepEqual(adapted.sourceReferenceIds, ["fixture:ojhayugma"]);
  assert.ok(adapted.warnings?.some((warning: string) => warning.includes("not practitioner-certified")));
  assert.throws(() => toSthanaOjhayugmaSubcomponentValue(null as any), /valid research-only Ojhayugma/);
});
