import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aggregateSthanaBalaResearch, STHANA_BALA_SUBCOMPONENTS, toShadbalaSthanaComponentValue } from "./shadbala-sthana-aggregation.research";
import { aggregateShadbalaResearch, SHADBALA_COMPONENTS } from "./shadbala-aggregation.research";

const subcomponents = Object.fromEntries(STHANA_BALA_SUBCOMPONENTS.map((name, index) => [
  name,
  { virupas: (index + 1) * 10, algorithmId: name + "-fixture-v1", sourceReferenceIds: ["fixture:" + name] },
])) as any;

test("aggregates all five Sthana Bala subcomponents and converts Virupas to Rupas", () => {
  const result = aggregateSthanaBalaResearch({ planet: "sun", subcomponents });
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.totalVirupas, 150);
  assert.equal(result.totalRupas, 2.5);
  assert.deepEqual(result.missingSourceReferenceIds, []);
});

test("surfaces missing source references without claiming approval", () => {
  const result = aggregateSthanaBalaResearch({
    planet: "saturn",
    subcomponents: { ...subcomponents, drekkana: { ...subcomponents.drekkana, sourceReferenceIds: [] } },
  });
  assert.deepEqual(result.missingSourceReferenceIds, ["drekkana"]);
  assert.equal(result.releaseStatus, "research_only");
});

test("rejects missing, out-of-range, malformed and non-finite subcomponent values", () => {
  assert.throws(() => aggregateSthanaBalaResearch({ planet: "rahu" as any, subcomponents }), /classical Shadbala planet/);
  assert.throws(() => aggregateSthanaBalaResearch({ planet: "sun", subcomponents: { ...subcomponents, ojhayugma: undefined } as any }), /ojhayugma virupas/);
  assert.throws(() => aggregateSthanaBalaResearch({ planet: "sun", subcomponents: { ...subcomponents, uccha: { ...subcomponents.uccha, virupas: 61 } } }), /uccha virupas/);
  assert.throws(() => aggregateSthanaBalaResearch({ planet: "sun", subcomponents: { ...subcomponents, kendradi: { ...subcomponents.kendradi, virupas: Number.NaN } } }), /kendradi virupas/);
  assert.throws(() => aggregateSthanaBalaResearch({ planet: "sun", subcomponents: { ...subcomponents, saptavargaja: { ...subcomponents.saptavargaja, algorithmId: " " } } }), /algorithm identifier/);
});


test("adapts Sthana Bala into the six-component Shadbala contract without losing provenance warnings", () => {
  const sthana = aggregateSthanaBalaResearch({
    planet: "mars",
    subcomponents: {
      ...subcomponents,
      drekkana: { ...subcomponents.drekkana, sourceReferenceIds: [] },
    },
  });
  const sthanaValue = toShadbalaSthanaComponentValue(sthana);
  assert.equal(sthanaValue.virupas, 150);
  assert.equal(sthanaValue.algorithmId, sthana.algorithm);
  assert.ok(sthanaValue.warnings.some((warning) => warning.includes("drekkana")));
  const remaining = Object.fromEntries(SHADBALA_COMPONENTS.filter((name) => name !== "sthana").map((name) => [
    name,
    { virupas: 1, algorithmId: name + "-fixture-v1", sourceReferenceIds: ["fixture:" + name] },
  ])) as any;
  const total = aggregateShadbalaResearch({
    planet: "mars",
    components: { ...remaining, sthana: sthanaValue },
  });
  assert.equal(total.totalVirupas, 155);
  assert.ok(total.warnings.some((warning) => warning.includes("drekkana")));
});
