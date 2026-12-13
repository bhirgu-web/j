import assert from "node:assert/strict";
import test from "node:test";
import { aggregateKalaBalaResearch, KALA_BALA_COMPONENTS, toShadbalaKalaComponentValue } from "./kala-bala.research";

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


test("adapts complete Kala Bala into the Shadbala component contract", () => {
  const result = aggregateKalaBalaResearch(fixture);
  const adapted = toShadbalaKalaComponentValue(result);
  assert.equal(adapted.virupas, result.totalVirupas);
  assert.equal(adapted.algorithmId, result.algorithm);
  assert.equal(adapted.sourceReferenceIds.length, 8);
  assert.ok(adapted.warnings?.some((warning) => warning.includes("research-only eight-part Kala Bala")));
  assert.throws(() => toShadbalaKalaComponentValue(null as any), /complete research-only Kala Bala/);
});

test("preserves missing Kala component references in the Shadbala adapter warnings", () => {
  const result = aggregateKalaBalaResearch(fixture.map((item) => ({ ...item, sourceReferenceIds: [] })));
  const adapted = toShadbalaKalaComponentValue(result);
  assert.deepEqual(adapted.sourceReferenceIds, []);
  assert.equal(adapted.warnings?.filter((warning) => warning.includes("Missing source reference")).length, 8);
});


test("rejects incomplete or duplicate Kala components at the Shadbala adapter boundary", () => {
  const result = aggregateKalaBalaResearch(fixture);
  assert.throws(() => toShadbalaKalaComponentValue({
    ...result, components: result.components.slice(1),
  } as any), /complete research-only Kala Bala/);
  assert.throws(() => toShadbalaKalaComponentValue({
    ...result, components: [...result.components.slice(0, 7), result.components[0]],
  } as any), /complete research-only Kala Bala/);
});


test("rejects tampered totals and invalid component provenance at the Shadbala adapter boundary", () => {
  const result = aggregateKalaBalaResearch(fixture);
  assert.throws(() => toShadbalaKalaComponentValue({
    ...result, totalVirupas: result.totalVirupas + 1,
  }), /totals must equal/);
  assert.throws(() => toShadbalaKalaComponentValue({
    ...result, totalRupas: result.totalRupas + 1,
  }), /totals must equal/);
  assert.throws(() => toShadbalaKalaComponentValue({
    ...result,
    components: result.components.map((item, index) => index === 0
      ? { ...item, algorithmId: " " }
      : item),
  }), /valid values and provenance/);
});


test("rejects duplicate source references and overflowing Kala Bala totals", () => {
  assert.throws(() => aggregateKalaBalaResearch(fixture.map((item, index) => index === 0
    ? { ...item, sourceReferenceIds: ["src:x", "src:x"] }
    : item)), /must not contain duplicates/);
  assert.throws(() => aggregateKalaBalaResearch(fixture.map((item) => ({
    ...item, virupas: Number.MAX_VALUE,
  }))), /Combined Kala Bala total must remain finite/);
});

test("adapter rejects duplicate source IDs and invalid component names", () => {
  const result = aggregateKalaBalaResearch(fixture);
  assert.throws(() => toShadbalaKalaComponentValue({
    ...result,
    components: result.components.map((item, index) => index === 0
      ? { ...item, sourceReferenceIds: ["src:x", "src:x"] }
      : item),
  }), /valid values and provenance/);
  assert.throws(() => toShadbalaKalaComponentValue({
    ...result,
    components: result.components.map((item, index) => index === 0
      ? { ...item, component: "unknown" }
      : item),
  } as any), /complete research-only Kala Bala/);
});
