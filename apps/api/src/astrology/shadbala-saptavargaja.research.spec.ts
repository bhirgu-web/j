import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateSaptavargajaBalaResearch, SAPTAVARGAJA_VARGAS, toSthanaSaptavargajaSubcomponentValue } from "./shadbala-saptavargaja.research";
import { aggregateSthanaBalaResearch, STHANA_BALA_SUBCOMPONENTS } from "./shadbala-sthana-aggregation.research";

const vargas = Object.fromEntries(SAPTAVARGAJA_VARGAS.map((name, index) => [
  name,
  { virupas: (index + 1) * 5, dignityCode: "fixture_dignity_" + name, algorithmId: "fixture-" + name, sourceReferenceIds: ["fixture:" + name] },
])) as any;

test("aggregates exactly the seven declared vargas and converts Virupas to Rupas", () => {
  const result = calculateSaptavargajaBalaResearch({ planet: "jupiter", conventionId: "fixture-v1", vargas });
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.totalVirupas, 140);
  assert.equal(result.totalRupas, Number((140 / 60).toFixed(6)));
  assert.deepEqual(Object.keys(result.vargas), [...SAPTAVARGAJA_VARGAS]);
  assert.deepEqual(result.missingSourceReferenceIds, []);
});

test("preserves missing source references and convention warnings", () => {
  const result = calculateSaptavargajaBalaResearch({
    planet: "venus",
    conventionId: "fixture-v1",
    vargas: { ...vargas, D9: { ...vargas.D9, sourceReferenceIds: [], warnings: ["review D9 source"] } },
  });
  assert.deepEqual(result.missingSourceReferenceIds, ["D9"]);
  assert.ok(result.warnings.some((warning) => warning.includes("review D9 source")));
  assert.ok(result.warnings.some((warning) => warning.includes("D9")));
});

test("rejects missing vargas, negative values and malformed provenance", () => {
  assert.throws(() => calculateSaptavargajaBalaResearch({ planet: "rahu" as any, conventionId: "v1", vargas }), /classical Shadbala planet/);
  assert.throws(() => calculateSaptavargajaBalaResearch({ planet: "sun", conventionId: "v1", vargas: { ...vargas, D7: undefined } as any }), /D7 virupas/);
  assert.throws(() => calculateSaptavargajaBalaResearch({ planet: "sun", conventionId: "v1", vargas: { ...vargas, D2: { ...vargas.D2, virupas: -1 } } }), /D2 virupas/);
  assert.throws(() => calculateSaptavargajaBalaResearch({ planet: "sun", conventionId: " ", vargas }), /conventionId/);
  assert.throws(() => calculateSaptavargajaBalaResearch({ planet: "sun", conventionId: "v1", vargas: { ...vargas, D12: { ...vargas.D12, algorithmId: "" } } }), /algorithm identifier/);
});


test("adapts Saptavargaja output to Sthana Bala while preserving source warnings", () => {
  const result = calculateSaptavargajaBalaResearch({
    planet: "mercury",
    conventionId: "fixture-v1",
    vargas: { ...vargas, D30: { ...vargas.D30, sourceReferenceIds: [] } },
  });
  const adapted = toSthanaSaptavargajaSubcomponentValue(result);
  assert.equal(adapted.virupas, result.totalVirupas);
  assert.equal(adapted.algorithmId, result.algorithm);
  assert.ok(adapted.warnings.some((warning) => warning.includes("D30")));
});


test("integrates Saptavargaja with the five-part Sthana Bala aggregation", () => {
  const saptavargaja = calculateSaptavargajaBalaResearch({
    planet: "sun",
    conventionId: "fixture-v1",
    vargas,
  });
  const saptavargajaValue = toSthanaSaptavargajaSubcomponentValue(saptavargaja);
  const remaining = Object.fromEntries(
    STHANA_BALA_SUBCOMPONENTS.filter((name) => name !== "saptavargaja").map((name) => [
      name,
      { virupas: 5, algorithmId: name + "-fixture-v1", sourceReferenceIds: ["fixture:" + name] },
    ]),
  ) as any;
  const sthana = aggregateSthanaBalaResearch({
    planet: "sun",
    subcomponents: { ...remaining, saptavargaja: saptavargajaValue },
  });
  assert.equal(sthana.totalVirupas, 145);
  assert.equal(sthana.releaseStatus, "research_only");
  assert.deepEqual(sthana.missingSourceReferenceIds, []);
});
