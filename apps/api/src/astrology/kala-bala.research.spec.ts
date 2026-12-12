import assert from "node:assert/strict";
import test from "node:test";
import { aggregateKalaBalaResearch, KALA_BALA_COMPONENTS } from "./kala-bala.research";

const fixture = KALA_BALA_COMPONENTS.map((component, index) => ({
  component,
  virupas: (index + 1) * 3,
  algorithmId: component + "-fixture-v1",
  conventionId: component + "-convention-research-v1",
  sourceReferenceIds: ["fixture:" + component],
}));

test("aggregates all eight Kala Bala subcomponents", () => {
  const result = aggregateKalaBalaResearch(fixture);
  assert.equal(result.totalVirupas, 108);
  assert.equal(result.totalRupas, 1.8);
  assert.deepEqual(result.components.map((item) => item.component), [...KALA_BALA_COMPONENTS]);
  assert.equal(result.warnings.some((warning) => warning.includes("Missing source")), false);
});

test("requires every Kala Bala component exactly once", () => {
  assert.throws(() => aggregateKalaBalaResearch(fixture.slice(0, 7)), /Missing Kala Bala components/);
  assert.throws(() => aggregateKalaBalaResearch([...fixture, fixture[0]]), /Duplicate Kala Bala component/);
});

test("rejects invalid values and missing provenance", () => {
  assert.throws(() => aggregateKalaBalaResearch(fixture.map((item, i) => i === 0 ? { ...item, virupas: -1 } : item)), /non-negative/);
  assert.throws(() => aggregateKalaBalaResearch(fixture.map((item, i) => i === 1 ? { ...item, algorithmId: " " } : item)), /algorithm ID/);
  assert.throws(() => aggregateKalaBalaResearch(fixture.map((item, i) => i === 2 ? { ...item, conventionId: "" } : item)), /convention ID/);
});

test("warns when source references are absent", () => {
  const result = aggregateKalaBalaResearch(fixture.map((item) => ({ ...item, sourceReferenceIds: [] })));
  assert.equal(result.warnings.filter((warning) => warning.includes("Missing source reference")).length, 8);
});
