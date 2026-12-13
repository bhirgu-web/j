import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aggregateSthanaBalaResearch, STHANA_BALA_SUBCOMPONENTS } from "./shadbala-sthana-aggregation.research";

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
