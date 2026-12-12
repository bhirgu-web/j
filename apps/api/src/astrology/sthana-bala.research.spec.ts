import assert from "node:assert/strict";
import test from "node:test";
import { aggregateSthanaBalaResearch, STHANA_BALA_COMPONENTS } from "./sthana-bala.research";

const fixture = STHANA_BALA_COMPONENTS.map((component, index) => ({
  component,
  virupas: (index + 1) * 6,
  algorithmId: component + "-fixture-v1",
  conventionId: component + "-convention-research-v1",
  sourceReferenceIds: ["fixture:" + component],
}));

test("aggregates all five Sthana Bala subcomponents into Virupas and Rupas", () => {
  const result = aggregateSthanaBalaResearch(fixture);
  assert.equal(result.totalVirupas, 90);
  assert.equal(result.totalRupas, 1.5);
  assert.deepEqual(result.components.map((item) => item.component), [...STHANA_BALA_COMPONENTS]);
  assert.equal(result.warnings.some((warning) => warning.includes("Missing source")), false);
});

test("requires every subcomponent exactly once", () => {
  assert.throws(() => aggregateSthanaBalaResearch(fixture.slice(0, 4)), /Missing Sthana Bala components/);
  assert.throws(() => aggregateSthanaBalaResearch([...fixture, fixture[0]]), /Duplicate Sthana Bala component/);
});

test("rejects invalid values and missing provenance identifiers", () => {
  assert.throws(() => aggregateSthanaBalaResearch(fixture.map((item, i) => i === 0 ? { ...item, virupas: -1 } : item)), /non-negative/);
  assert.throws(() => aggregateSthanaBalaResearch(fixture.map((item, i) => i === 1 ? { ...item, algorithmId: " " } : item)), /algorithm ID/);
  assert.throws(() => aggregateSthanaBalaResearch(fixture.map((item, i) => i === 2 ? { ...item, conventionId: "" } : item)), /convention ID/);
});

test("warns when supplied subcomponents have no source references", () => {
  const result = aggregateSthanaBalaResearch(fixture.map((item) => ({ ...item, sourceReferenceIds: [] })));
  assert.equal(result.warnings.filter((warning) => warning.includes("Missing source reference")).length, 5);
});
