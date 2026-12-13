import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateSaptavargajaBalaResearch, SAPTAVARGAJA_VARGAS, toSthanaSaptavargajaSubcomponentValue } from "./shadbala-saptavargaja.research";
import { aggregateSthanaBalaResearch } from "./shadbala-sthana-aggregation.research";
import { calculateUchchaBalaResearch, toSthanaUcchaSubcomponentValue } from "./shadbala-uccha.research";
import { calculateOjhayugmaBalaResearch, toSthanaOjhayugmaSubcomponentValue, type OjhayugmaBalaConvention } from "./shadbala-ojhayugma.research";
import { calculateKendradiBalaResearch, toSthanaKendradiSubcomponentValue } from "./shadbala-kendradi.research";
import { calculateDrekkanaBalaResearch, toSthanaDrekkanaSubcomponentValue, type DrekkanaBalaConvention } from "./shadbala-drekkana.research";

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


test("integrates all five calculator adapters with the Sthana Bala aggregation", () => {
  const saptavargaja = calculateSaptavargajaBalaResearch({
    planet: "sun",
    conventionId: "fixture-saptavargaja-v1",
    vargas,
  });
  const saptavargajaValue = toSthanaSaptavargajaSubcomponentValue(saptavargaja);

  const uccha = calculateUchchaBalaResearch({
    planet: "sun",
    planetLongitudeDegrees: 10,
    exaltationLongitudeDegrees: 10,
    conventionId: "fixture-uccha-v1",
    sourceReferenceIds: ["fixture:uccha"],
  });

  const ojhayugmaConvention: OjhayugmaBalaConvention = {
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
  const ojhayugma = calculateOjhayugmaBalaResearch({
    planet: "sun", signNumber: 1, convention: ojhayugmaConvention,
  });

  const kendradi = calculateKendradiBalaResearch({
    houseNumber: 1,
    conventionId: "fixture-kendradi-v1",
    sourceReferenceIds: ["fixture:kendradi"],
  });

  const drekkanaConvention: DrekkanaBalaConvention = {
    conventionId: "fixture-drekkana-v1",
    sourceReferenceIds: ["fixture:drekkana"],
    scores: {
      sun: [5, 10, 15], moon: [5, 10, 15], mars: [5, 10, 15],
      mercury: [5, 10, 15], jupiter: [5, 10, 15], venus: [5, 10, 15],
      saturn: [5, 10, 15],
    },
  };
  const drekkana = calculateDrekkanaBalaResearch({
    planet: "sun", longitudeWithinSignDegrees: 5, convention: drekkanaConvention,
  });

  const sthana = aggregateSthanaBalaResearch({
    planet: "sun",
    subcomponents: {
      uccha: toSthanaUcchaSubcomponentValue(uccha),
      saptavargaja: saptavargajaValue,
      ojhayugma: toSthanaOjhayugmaSubcomponentValue(ojhayugma),
      kendradi: toSthanaKendradiSubcomponentValue(kendradi),
      drekkana: toSthanaDrekkanaSubcomponentValue(drekkana),
    },
  });
  assert.equal(sthana.totalVirupas, 275);
  assert.equal(sthana.releaseStatus, "research_only");
  assert.deepEqual(sthana.missingSourceReferenceIds, []);
  assert.equal(sthana.subcomponents.uccha.virupas, 60);
  assert.equal(sthana.subcomponents.saptavargaja.virupas, 140);
  assert.equal(sthana.subcomponents.ojhayugma.virupas, 10);
  assert.equal(sthana.subcomponents.kendradi.virupas, 60);
  assert.equal(sthana.subcomponents.drekkana.virupas, 5);
});
