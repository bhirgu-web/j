import assert from "node:assert/strict";
import test from "node:test";
import { buildShadbalaReadinessResearch, SHADBALA_READINESS_COMPONENTS } from "./shadbala-readiness.research";

const planets = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"] as const;

test("marks every Shadbala component blocked until conventions and inputs are reviewed", () => {
  for (const planet of planets) {
    const readiness = buildShadbalaReadinessResearch(planet);
    assert.equal(readiness.releaseStatus, "research_only");
    assert.equal(readiness.status, "not_calculated");
    assert.equal(readiness.isComplete, false);
    assert.deepEqual(readiness.missingComponents, [...SHADBALA_READINESS_COMPONENTS]);
    assert.equal(readiness.totalVirupas, null);
    assert.equal(readiness.totalRupas, null);
    for (const component of SHADBALA_READINESS_COMPONENTS) {
      assert.equal(readiness.components[component].status, "blocked");
      assert.ok(readiness.components[component].missingRequirements.length > 0);
    }
  }
});

test("rejects non-classical bodies instead of inventing a Shadbala result", () => {
  for (const body of ["rahu", "ketu", "ascendant", "pluto", ""] as const) {
    assert.throws(
      () => buildShadbalaReadinessResearch(body as never),
      /supported classical Shadbala planet/,
    );
  }
});

test("returns independent requirement arrays for each result", () => {
  const first = buildShadbalaReadinessResearch("mars");
  const second = buildShadbalaReadinessResearch("mars");
  first.components.sthana.missingRequirements.push("caller mutation");
  assert.equal(second.components.sthana.missingRequirements.includes("caller mutation"), false);
});
