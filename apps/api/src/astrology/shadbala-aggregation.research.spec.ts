import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aggregateShadbalaResearch, SHADBALA_COMPONENTS } from "./shadbala-aggregation.research";

const components = Object.fromEntries(SHADBALA_COMPONENTS.map((name, index) => [
  name, { virupas: (index + 1) * 10, algorithmId: name + "-fixture-v1", sourceReferenceIds: ["fixture:" + name] },
])) as any;

test("aggregates all six Shadbala components and converts virupas to rupas", () => {
  const result = aggregateShadbalaResearch({ planet: "sun", components, minimumRequiredVirupas: 200 });
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.totalVirupas, 210);
  assert.equal(result.totalRupas, 3.5);
  assert.equal(result.components.sthana.rupas, 10 / 60);
  assert.equal(result.meetsSuppliedMinimum, true);
  assert.deepEqual(result.missingSourceReferenceIds, []);
});

test("does not invent minimum thresholds and reports missing source provenance", () => {
  const unreferenced = { ...components, drik: { ...components.drik, sourceReferenceIds: [] } };
  const result = aggregateShadbalaResearch({ planet: "saturn", components: unreferenced });
  assert.equal(result.minimumRequiredVirupas, null);
  assert.equal(result.meetsSuppliedMinimum, null);
  assert.deepEqual(result.missingSourceReferenceIds, ["drik"]);
});

test("rejects incomplete, negative, non-finite and untraceable component inputs", () => {
  assert.throws(() => aggregateShadbalaResearch({ planet: "rahu" as any, components }), /supported classical planet/);
  assert.throws(() => aggregateShadbalaResearch({ planet: "sun", components: { ...components, kala: undefined } as any }), /kala virupas/);
  assert.throws(() => aggregateShadbalaResearch({ planet: "sun", components: { ...components, dig: { ...components.dig, virupas: -1 } } }), /dig virupas/);
  assert.throws(() => aggregateShadbalaResearch({ planet: "sun", components: { ...components, drik: { ...components.drik, algorithmId: " " } } }), /algorithm identifier/);
  assert.throws(() => aggregateShadbalaResearch({ planet: "sun", components, minimumRequiredVirupas: Number.NaN }), /minimumRequiredVirupas/);
});


test("allows negative Drik Bala while rejecting negative values for other components", () => {
  const result = aggregateShadbalaResearch({
    planet: "moon",
    components: {
      ...components,
      drik: { ...components.drik, virupas: -25, algorithmId: "drik-sphuta-v1" },
    },
  });
  assert.equal(result.components.drik.virupas, -25);
  assert.equal(result.totalVirupas, 125);
  assert.throws(() => aggregateShadbalaResearch({
    planet: "moon",
    components: {
      ...components,
      sthana: { ...components.sthana, virupas: -1 },
    },
  }), /sthana virupas/);
});
