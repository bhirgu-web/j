import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aggregateShadbalaResearch } from "./shadbala-aggregation.research";
import { aggregateSthanaBalaResearch, toShadbalaSthanaComponentValue } from "./shadbala-sthana-aggregation.research";
import { calculateDigBalaResearch, toShadbalaDigComponentValue } from "./shadbala-dig.research";
import { calculateNaisargikaBalaResearch, toShadbalaNaisargikaComponentValue } from "./shadbala-naisargika.research";
import { calculateCheshtaKendraBalaResearch, toShadbalaCheshtaComponentValue } from "./shadbala-cheshta-kendra.research";
import { calculateDrikBalaResearch, toShadbalaDrikComponentValue } from "./shadbala-drik.research";
import { aggregateKalaBalaResearch, KALA_BALA_COMPONENTS, toShadbalaKalaComponentValue } from "./kala-bala.research";

test("connects all six research calculators/aggregators to total Shadbala", () => {
  const sthana = aggregateSthanaBalaResearch({
    planet: "sun",
    subcomponents: {
      uccha: { virupas: 5, algorithmId: "fixture-uccha", sourceReferenceIds: ["fixture:uccha"] },
      saptavargaja: { virupas: 5, algorithmId: "fixture-saptavargaja", sourceReferenceIds: ["fixture:saptavargaja"] },
      ojhayugma: { virupas: 5, algorithmId: "fixture-ojhayugma", sourceReferenceIds: ["fixture:ojhayugma"] },
      kendradi: { virupas: 5, algorithmId: "fixture-kendradi", sourceReferenceIds: ["fixture:kendradi"] },
      drekkana: { virupas: 5, algorithmId: "fixture-drekkana", sourceReferenceIds: ["fixture:drekkana"] },
    },
  });
  const dig = calculateDigBalaResearch({
    planet: "sun", planetLongitudeDegrees: 0,
    strongestPointLongitudeDegrees: 0, weakestPointLongitudeDegrees: 180,
    sourceReferenceIds: ["fixture:dig"],
  });
  const kala = aggregateKalaBalaResearch(KALA_BALA_COMPONENTS.map((component, index) => ({
    component,
    virupas: (index + 1),
    algorithmId: "fixture-" + component,
    conventionId: "fixture-kala-v1",
    sourceReferenceIds: ["fixture:" + component],
  })));
  const cheshta = calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 90,
    conventionId: "fixture-cheshta-v1", sourceReferenceIds: ["fixture:cheshta"],
  });
  const naisargika = calculateNaisargikaBalaResearch("sun");
  const drik = calculateDrikBalaResearch({
    targetPlanet: "sun",
    conventionId: "fixture-drik-v1",
    receivedAspects: [{
      aspectingPlanet: "mars", sphutaDrishtiVirupas: 20,
      nature: "malefic", sourceReferenceIds: ["fixture:drik"],
    }],
  });

  const result = aggregateShadbalaResearch({
    planet: "sun",
    components: {
      sthana: toShadbalaSthanaComponentValue(sthana),
      dig: toShadbalaDigComponentValue(dig),
      kala: toShadbalaKalaComponentValue(kala),
      cheshta: toShadbalaCheshtaComponentValue(cheshta),
      naisargika: toShadbalaNaisargikaComponentValue(naisargika),
      drik: toShadbalaDrikComponentValue(drik),
    },
  });

  assert.equal(sthana.totalVirupas, 25);
  assert.equal(kala.totalVirupas, 36);
  assert.equal(drik.virupas, -5);
  assert.equal(result.totalVirupas, 206);
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.components.drik.virupas, -5);
  assert.deepEqual(result.missingSourceReferenceIds, ["naisargika"]);
  assert.ok(result.warnings.some((warning) => warning.includes("No source reference")));
});
