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


test("requires exactly six component keys and rejects extra or missing keys", () => {
  assert.throws(() => aggregateShadbalaResearch({
    planet: "sun",
    components: { ...components, extra: components.dig } as any,
  }), /Exactly the six supported/);
  const { kala, ...missing } = components;
  assert.throws(() => aggregateShadbalaResearch({
    planet: "sun",
    components: missing as any,
  }), /Exactly the six supported/);
});

test("rejects duplicate source IDs, malformed warnings and overflowing totals", () => {
  assert.throws(() => aggregateShadbalaResearch({
    planet: "sun",
    components: {
      ...components,
      sthana: { ...components.sthana, sourceReferenceIds: ["source:a", "source:a"] },
    },
  }), /must not contain duplicates/);
  assert.throws(() => aggregateShadbalaResearch({
    planet: "sun",
    components: {
      ...components,
      dig: { ...components.dig, warnings: [42] as any },
    },
  }), /warnings must be non-empty bounded strings/);
  assert.throws(() => aggregateShadbalaResearch({
    planet: "sun",
    components: Object.fromEntries(SHADBALA_COMPONENTS.map((name) => [
      name, { virupas: Number.MAX_VALUE, algorithmId: "overflow-v1", sourceReferenceIds: [] },
    ])) as any,
  }), /combined Shadbala total must remain finite/);
});


test("bounds algorithm identifiers, provenance references and warning collections", () => {
  assert.throws(() => aggregateShadbalaResearch({
    planet: "sun",
    components: { ...components, sthana: { ...components.sthana, algorithmId: "x".repeat(161) } },
  }), /algorithm identifier/);
  assert.throws(() => aggregateShadbalaResearch({
    planet: "sun",
    components: { ...components, sthana: { ...components.sthana, sourceReferenceIds: Array.from({ length: 51 }, (_, i) => "ref:" + i) } },
  }), /sourceReferenceIds must be an array/);
  assert.throws(() => aggregateShadbalaResearch({
    planet: "sun",
    components: { ...components, sthana: { ...components.sthana, warnings: Array.from({ length: 51 }, () => "warning") } },
  }), /warnings must be non-empty bounded strings/);
  const result = aggregateShadbalaResearch({
    planet: "sun",
    components: { ...components, sthana: { ...components.sthana, algorithmId: "  normalized-id  " } },
  });
  assert.equal(result.components.sthana.algorithmId, "normalized-id");
});
